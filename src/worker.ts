import type { Pool } from 'pg';
import { listenComments } from './comments';
import { listenMessages } from './messages';
import { listenTasks } from './tasks';
import type { MetaApi } from './meta';

export const runWorker = async (
	pool: Pool,
	meta: MetaApi,
	isEnabled: (customerId: string) => Promise<boolean>,
	link: URL,
	signal: AbortSignal,
): Promise<void> => {
	await Promise.all([
		listenComments(pool, meta, isEnabled, link),
		listenMessages(pool, meta),
		listenTasks(pool, meta, isEnabled, signal),
	]);
};
