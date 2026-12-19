import {
	createEffect,
	createMemo,
	createSignal,
	type Accessor,
} from 'solid-js';
import type { SQLocal } from '../client.js';
import { sqlTag } from '../lib/sql-tag.js';
import type { ReactiveQueryStatus, StatementInput } from '../types.js';

/**
 * A primitive for using reactive SQL queries in Solid components.
 * @see {@link https://sqlocal.dev/api/reactivequery#solid}
 */
export function useReactiveQuery<Result extends Record<string, any>>(
	db: SQLocal | Accessor<SQLocal>,
	query: StatementInput<Result>
): {
	data: Accessor<Result[]>;
	error: Accessor<Error | undefined>;
	status: Accessor<ReactiveQueryStatus>;
} {
	const [data, setData] = createSignal<Result[]>([]);
	const [error, setError] = createSignal<Error | undefined>(undefined);
	const [pending, setPending] = createSignal<boolean>(true);

	createEffect(
		() => ({
			db: typeof db === 'function' ? db() : db,
			statement: typeof query === 'function' ? query(sqlTag) : query,
		}),
		({ db, statement }) => {
			setPending(true);

			const subscription = db.reactiveQuery(statement).subscribe(
				(results) => {
					setData(results);
					setError(undefined);
					setPending(false);
				},
				(err) => {
					setError(err);
				}
			);

			return () => {
				subscription.unsubscribe();
			};
		}
	);

	const status = createMemo<ReactiveQueryStatus>(() => {
		const hasError = !!error();
		const isPending = pending();
		if (hasError) return 'error';
		if (isPending) return 'pending';
		return 'ok';
	});

	return {
		data,
		error,
		status,
	};
}
