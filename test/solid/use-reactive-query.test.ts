import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { createRoot, createSignal, flush } from 'solid-js';
import { SQLocal } from '../../src/client.js';
import { useReactiveQuery } from '../../src/solid/index.js';
import { sleep } from '../test-utils/sleep.js';
import { testVariation } from '../test-utils/test-variation.js';

describe.each(testVariation('solid-use-reactive-query'))(
	'solid useReactiveQuery ($type)',
	async ({ path }) => {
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

		it('should return reactive query data', async () => {
			const { groceries, dispose } = createRoot((dispose) => {
				const groceries = useReactiveQuery<{ name: string }>(
					db,
					(sql) => sql`SELECT name FROM groceries`
				);
				return { groceries, dispose };
			});

			expect(groceries.status()).toBe('pending');
			expect(groceries.data()).toEqual([]);
			expect(groceries.error()).toBeUndefined();

			await vi.waitUntil(() => groceries.status() === 'ok');
			expect(groceries.data()).toEqual([]);

			await db.sql`INSERT INTO groceries (name) VALUES ('bread'), ('eggs')`;
			await vi.waitUntil(() => groceries.data().length === 2);

			expect(groceries.data()).toEqual([{ name: 'bread' }, { name: 'eggs' }]);
			expect(groceries.error()).toBeUndefined();
			expect(groceries.status()).toBe('ok');

			dispose();
		});

		it('should resubscribe when a signal used in the query changes', async () => {
			await db.sql`INSERT INTO groceries (name) VALUES ('bread'), ('eggs')`;

			const [name, setName] = createSignal('bread');
			const { groceries, dispose } = createRoot((dispose) => {
				const groceries = useReactiveQuery<{ name: string }>(
					() => db,
					(sql) => sql`SELECT name FROM groceries WHERE name = ${name()}`
				);
				return { groceries, dispose };
			});

			await vi.waitUntil(() => groceries.status() === 'ok');
			expect(groceries.data()).toEqual([{ name: 'bread' }]);

			setName('eggs');
			flush();
			expect(groceries.status()).toBe('pending');

			await vi.waitUntil(() => groceries.status() === 'ok');
			expect(groceries.data()).toEqual([{ name: 'eggs' }]);

			dispose();
		});

		it('should return an error if the query fails', async () => {
			const { groceries, dispose } = createRoot((dispose) => {
				const groceries = useReactiveQuery(
					db,
					(sql) => sql`SELECT * FROM nonexistent`
				);
				return { groceries, dispose };
			});

			await vi.waitUntil(() => groceries.status() === 'error');
			expect(groceries.error()).toBeInstanceOf(Error);
			expect(groceries.data()).toEqual([]);

			dispose();
		});

		it('should unsubscribe when its owner is disposed', async () => {
			const { groceries, dispose } = createRoot((dispose) => {
				const groceries = useReactiveQuery(
					db,
					(sql) => sql`SELECT * FROM groceries`
				);
				return { groceries, dispose };
			});
			const callback = vi.fn();
			const { unsubscribe } = db
				.reactiveQuery((sql) => sql`SELECT * FROM groceries`)
				.subscribe(callback);

			await vi.waitUntil(() => groceries.status() === 'ok');
			dispose();

			await db.sql`INSERT INTO groceries (name) VALUES ('bread')`;
			await vi.waitUntil(() => callback.mock.lastCall?.[0].length === 1);
			await sleep(100);

			expect(groceries.data()).toEqual([]);

			unsubscribe();
		});
	}
);
