import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { MetaApi } from './meta';

const queueReady = 'queueReady';

export const listenComments = async (
	pool: Pool,
	meta: MetaApi,
	isEnabled: (customerId: string) => Promise<boolean>,
	link: URL,
): Promise<void> => {
	await meta.listenComments(async (comment) => {
		if (comment.text.trim().toLowerCase() !== 'pricing' || !await isEnabled(comment.customerId)) return;
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			const workflowId = randomUUID();
			const commentTaskId = randomUUID();
			const replyId = randomUUID();
			const waitId = randomUUID();
			const directId = randomUUID();
			const inserted = await client.query({
				name: 'insertTrigger',
				text: `
					INSERT INTO task (id, "workflowId", "commentId", type, inputs)
					VALUES ($1, $2, $3, 'replyToComment', $4::jsonb)
					ON CONFLICT DO NOTHING RETURNING id
				`,
				values: [commentTaskId, workflowId, comment.commentId, {
					customerId: comment.customerId, commentId: comment.commentId, message: 'Sent you a DM!',
				}],
			});
			if (inserted.rowCount !== 0) {
				await client.query({
					name: 'insertSteps',
					text: `
						INSERT INTO task (id, "workflowId", "dependsOn", "commentId", type, inputs)
						VALUES
							($1, $4, NULL, $5, 'replyToDirect', $6::jsonb),
							($2, $4, $1, $5, 'waitForEmail', $7::jsonb),
							($3, $4, $2, $5, 'messageDirect', $8::jsonb)
					`,
					values: [replyId, waitId, directId, workflowId, comment.commentId,
						{ customerId: comment.customerId, commentId: comment.commentId, text: 'What is your email address?' },
						{ customerId: comment.customerId, recipientId: comment.fromId },
						{ customerId: comment.customerId, recipientId: comment.fromId, text: link.href },
					],
				});
				await client.query({ name: 'notifyReady', text: 'SELECT pg_notify($1, $2)', values: [queueReady, ''] });
			}
			await client.query('COMMIT');
		} catch (error) {
			await client.query('ROLLBACK');
			throw error;
		} finally {
			client.release();
		}
	});
};
