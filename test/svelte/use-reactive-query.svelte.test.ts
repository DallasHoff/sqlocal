import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { flushSync } from 'svelte';
import { SQLocal } from '../../src/client.js';
import { useReactiveQuery } from '../../src/svelte/index.svelte.js';
import { sleep } from '../test-utils/sleep.js';
import { testVariation } from '../test-utils/test-variation.js';

describe.each(testVariation('svelte-use-reactive-query'))(
	'svelte useReactiveQuery ($type)',
	({ path }) => {
		const db = new SQLocal({ databasePath: path, reactive: true });

		beforeEach(async () => {
			await db.sql`CREATE TABLE IF NOT EXISTS groceries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`;
		});

		afterEach(async () => {
			await db.sql`DROP TABLE IF EXISTS groceries`;
		});

		afterAll(async () => {
			await db.destroy();
		});

		it(
			'should return query data and update it',
			{ timeout: 3000 },
			async () => {
				let groceries!: ReturnType<typeof useReactiveQuery<{ name: string }>>;
				const cleanup = $effect.root(() => {
					groceries = useReactiveQuery(
						db,
						(sql) => sql`SELECT name FROM groceries`
					);
				});
				flushSync();

				expect(groceries.status).toBe('pending');
				expect(groceries.data).toEqual([]);
				expect(groceries.error).toBeUndefined();

				await vi.waitUntil(() => groceries.status === 'ok');
				expect(groceries.data).toEqual([]);

				await db.sql`INSERT INTO groceries (name) VALUES ('bread'), ('eggs')`;
				await vi.waitUntil(() => groceries.data.length === 2);
				expect(groceries.data).toEqual([{ name: 'bread' }, { name: 'eggs' }]);
				expect(groceries.status).toBe('ok');

				cleanup();
			}
		);

		it(
			'should resubscribe when state used by the arguments changes',
			{ timeout: 3000 },
			async () => {
				await db.sql`INSERT INTO groceries (name) VALUES ('bread'), ('eggs')`;

				let name = $state('bread');
				let groceries!: ReturnType<typeof useReactiveQuery<{ name: string }>>;
				const cleanup = $effect.root(() => {
					groceries = useReactiveQuery(
						() => db,
						(sql) => sql`SELECT name FROM groceries WHERE name = ${name}`
					);
				});
				flushSync();

				await vi.waitUntil(() => groceries.status === 'ok');
				expect(groceries.data).toEqual([{ name: 'bread' }]);

				name = 'eggs';
				flushSync();
				expect(groceries.status).toBe('pending');

				await vi.waitUntil(() => groceries.status === 'ok');
				expect(groceries.data).toEqual([{ name: 'eggs' }]);

				cleanup();
			}
		);

		it('should report query errors', async () => {
			let groceries!: ReturnType<typeof useReactiveQuery>;
			const cleanup = $effect.root(() => {
				groceries = useReactiveQuery(
					db,
					(sql) => sql`SELECT * FROM nonexistent`
				);
			});
			flushSync();

			await vi.waitUntil(() => groceries.status === 'error');
			expect(groceries.error).toBeInstanceOf(Error);
			expect(groceries.data).toEqual([]);

			cleanup();
		});

		it('should unsubscribe when the effect is destroyed', async () => {
			let groceries!: ReturnType<typeof useReactiveQuery>;
			const cleanup = $effect.root(() => {
				groceries = useReactiveQuery(db, (sql) => sql`SELECT * FROM groceries`);
			});
			flushSync();

			await vi.waitUntil(() => groceries.status === 'ok');
			cleanup();

			await db.sql`INSERT INTO groceries (name) VALUES ('bread')`;
			await sleep(100);
			expect(groceries.data).toEqual([]);
		});
	}
);
