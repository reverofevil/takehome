import { FacebookApiError } from '@openpromo/meta';
import { PassThrough } from 'node:stream';
import { escapeIdentifier, type Pool } from 'pg';
import * as v from 'valibot';
import type * as meta from './meta';

const queueReady = 'queueReady';
const apiErrors = Object.freeze({
	invalidParameter: 100,
	permissionDenied: 10,
	invalidToken: 190,
	permissionFirst: 200,
	permissionLast: 299,
});

type Task<Type, Inputs> = {
	/** Individual task row, not the workflow execution identifier. */
	readonly id: string;
	/** Operation to execute. */
	readonly type: Type;
	/** Validated projection of the row's JSON inputs. */
	readonly inputs: Inputs;
};

const createTaskSchema = <Type, Inputs>(
	type: v.GenericSchema<Type>,
	inputs: v.GenericSchema<Inputs>,
): v.GenericSchema<Task<Type, Inputs>> => v.object({ id: v.string(), type, inputs });

const MessageEvent: v.GenericSchema<meta.MessageEvent> = v.object({
	customerId: v.string(), fromId: v.string(), messageId: v.string(),
	text: v.string(), isEcho: v.boolean(), isDeleted: v.boolean(),
});

type WaitInputs = {
	/** Customer and sender identify the conversation to match. */
	readonly customerId: string;
	readonly recipientId: string;
	/** Added by the message listener before this wait becomes eligible. */
	readonly message: meta.MessageEvent;
};
const WaitInputs: v.GenericSchema<WaitInputs> = v.object({
	customerId: v.string(), recipientId: v.string(), message: MessageEvent,
});

type CommentTask = Task<'replyToComment', meta.ReplyToCommentRequest>;
const CommentTask = createTaskSchema(v.literal('replyToComment'), v.object({
	customerId: v.string(), commentId: v.string(), message: v.string(),
}));

type ReplyTask = Task<'replyToDirect', meta.ReplyToDirectRequest>;
const ReplyTask = createTaskSchema(v.literal('replyToDirect'), v.object({
	customerId: v.string(), commentId: v.string(), text: v.string(),
}));

type WaitTask = Task<'waitForEmail', WaitInputs>;
const WaitTask = createTaskSchema(v.literal('waitForEmail'), WaitInputs);

type DirectTask = Task<'messageDirect', meta.MessageDirectRequest>;
const DirectTask = createTaskSchema(v.literal('messageDirect'), v.object({
	customerId: v.string(), recipientId: v.string(), text: v.string(),
}));

type TaskEvent = CommentTask | ReplyTask | WaitTask | DirectTask;
const TaskEvent: v.GenericSchema<TaskEvent> = v.union([CommentTask, ReplyTask, WaitTask, DirectTask]);

type CommentReceipt = {
	readonly type: 'replyToComment';
	readonly id: string;
};
type ReplyReceipt = {
	readonly type: 'replyToDirect';
	readonly recipientId: string;
	readonly messageId: string;
};
type DirectReceipt = {
	readonly type: 'messageDirect';
	readonly recipientId: string;
	readonly messageId: string;
};
type EmailReceipt = {
	readonly type: 'waitForEmail';
	readonly messageId: string;
	readonly email: string;
};

type DoneTask = {
	readonly status: 'done';
	/** JSON result persisted before dependent tasks become eligible. */
	readonly result: CommentReceipt | ReplyReceipt | DirectReceipt | EmailReceipt;
};
type VoidTask = { readonly status: 'void' };
type FailedTask = { readonly status: 'fail' };
type TaskOutcome = DoneTask | VoidTask | FailedTask;

const onError = (error: unknown): TaskOutcome => {
	if (error instanceof FacebookApiError) {
		if (error.code === apiErrors.invalidParameter || error.code === apiErrors.permissionDenied || error.code === apiErrors.invalidToken) {
			return { status: 'void' };
		}
		if (error.code >= apiErrors.permissionFirst && error.code <= apiErrors.permissionLast) return { status: 'void' };
	}
	return { status: 'fail' };
};

const executeTask = async (api: meta.MetaApi, task: TaskEvent): Promise<TaskOutcome> => {
	try {
		if (task.type === 'replyToComment') {
			const result = await api.replyToComment(task.inputs);
			return { status: 'done', result: { type: 'replyToComment', id: result.id } };
		}
		if (task.type === 'replyToDirect') {
			const result = await api.replyToDirect(task.inputs);
			return {
				status: 'done',
				result: { type: 'replyToDirect', recipientId: result.recipientId, messageId: result.messageId },
			};
		}
		if (task.type === 'waitForEmail') {
			return {
				status: 'done',
				result: { type: 'waitForEmail', messageId: task.inputs.message.messageId, email: task.inputs.message.text.trim() },
			};
		}
		const result = await api.messageDirect(task.inputs);
		return {
			status: 'done',
			result: { type: 'messageDirect', recipientId: result.recipientId, messageId: result.messageId },
		};
	} catch (error) {
		return onError(error);
	}
};

const processTask = async (
	pool: Pool,
	api: meta.MetaApi,
	isEnabled: (customerId: string) => Promise<boolean>,
): Promise<boolean> => {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const claimed = await client.query({
			name: 'claimTask',
			text: `
				SELECT t.id, t.type, t.inputs FROM task t
				WHERE t.status = 'todo'
				AND (t."dependsOn" IS NULL OR EXISTS (
					SELECT 1 FROM task parent
					WHERE parent.id = t."dependsOn" AND parent.status = 'done'
				))
				AND (t.type <> 'waitForEmail' OR t.inputs ? 'message')
				ORDER BY t.id LIMIT 1 FOR UPDATE OF t SKIP LOCKED
			`,
		});
		const tasks = v.parse(v.array(TaskEvent), claimed.rows);
		for (const task of tasks) {
			await client.query({ name: 'lockTask', text: `UPDATE task SET status = 'lock' WHERE id = $1`, values: [task.id] });
			const outcome: TaskOutcome = await isEnabled(task.inputs.customerId)
				? await executeTask(api, task)
				: { status: 'void' };
			await client.query({
				name: 'finishTask',
				text: 'UPDATE task SET status = $2, result = $3::jsonb WHERE id = $1',
				values: [task.id, outcome.status, outcome.status === 'done' ? outcome.result : undefined],
			});
			await client.query({ name: 'notifyReady', text: 'SELECT pg_notify($1, $2)', values: [queueReady, ''] });
		}
		await client.query('COMMIT');
		return tasks.length > 0;
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
};

export const listenTasks = async (
	pool: Pool,
	api: meta.MetaApi,
	isEnabled: (customerId: string) => Promise<boolean>,
	signal: AbortSignal,
): Promise<void> => {
	if (signal.aborted) return;
	const listener = await pool.connect();
	const wakes = new PassThrough();
	// Coalesce wakes; the rows, not the notifications, are durable.
	const onWake = () => {
		if (!signal.aborted && !wakes.destroyed && wakes.readableLength === 0) {
			wakes.write(Buffer.from([1]));
		}
	};
	const onAbort = () => { wakes.end(); };
	const onError = (error: Error) => { wakes.destroy(error); };
	const timer = setInterval(onWake, 5_000);
	listener.on('notification', onWake);
	listener.on('error', onError);
	signal.addEventListener('abort', onAbort, { once: true });
	try {
		await listener.query(`LISTEN ${escapeIdentifier(queueReady)}`);
		if (signal.aborted) onAbort();
		onWake();
		for await (const wake of wakes) {
			if (signal.aborted) break;
			if (await processTask(pool, api, isEnabled)) onWake();
		}
	} finally {
		clearInterval(timer);
		signal.removeEventListener('abort', onAbort);
		listener.removeListener('notification', onWake);
		listener.removeListener('error', onError);
		wakes.destroy();
		listener.release(true);
	}
};
