import type { Pool } from 'pg';
import * as v from 'valibot';
import type { MetaApi } from './meta';

const queueReady = 'queueReady';
const Email = v.pipe(v.string(), v.trim(), v.email());

export const listenMessages = async (pool: Pool, meta: MetaApi): Promise<void> => {
	await meta.listenMessages(async (message) => {
		if (message.isEcho || message.isDeleted || !v.is(Email, message.text)) return;
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			await client.query({
				name: 'saveEmail',
				text: `
					UPDATE task SET inputs = jsonb_set(inputs, '{message}', $3::jsonb)
					WHERE type = 'waitForEmail' AND status = 'todo'
					AND inputs ->> 'customerId' = $1 AND inputs ->> 'recipientId' = $2
					AND NOT inputs ? 'message'
				`,
				values: [message.customerId, message.fromId, message],
			});
			await client.query({ name: 'notifyReady', text: 'SELECT pg_notify($1, $2)', values: [queueReady, ''] });
			await client.query('COMMIT');
		} catch (error) {
			await client.query('ROLLBACK');
			throw error;
		} finally {
			client.release();
		}
	});
};
