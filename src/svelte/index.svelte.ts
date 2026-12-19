/**
 * @module svelte
 */
/// <reference types="svelte" />
import type { SQLocal } from '../client.js';
import { sqlTag } from '../lib/sql-tag.js';
import type { ReactiveQueryStatus, StatementInput } from '../types.js';

/**
 * A rune function for using reactive SQL queries in Svelte components.
 * @see {@link https://sqlocal.dev/api/reactivequery#svelte}
 */
export function useReactiveQuery<Result extends Record<string, any>>(
	db: SQLocal | (() => SQLocal),
	query: StatementInput<Result>
): {
	readonly data: Result[];
	readonly error: Error | undefined;
	readonly status: ReactiveQueryStatus;
} {
	let data = $state.raw<Result[]>([]);
	let error = $state.raw<Error | undefined>(undefined);
	let pending = $state.raw<boolean>(true);

	$effect(() => {
		const dbValue = typeof db === 'function' ? db() : db;
		const queryValue = typeof query === 'function' ? query(sqlTag) : query;

		pending = true;

		const subscription = dbValue.reactiveQuery(queryValue).subscribe(
			(results) => {
				data = results;
				error = undefined;
				pending = false;
			},
			(err) => {
				error = err;
			}
		);

		return () => {
			subscription.unsubscribe();
		};
	});

	return {
		get data() {
			return data;
		},
		get error() {
			return error;
		},
		get status() {
			const hasError = !!error;
			const isPending = pending;
			if (hasError) return 'error';
			if (isPending) return 'pending';
			return 'ok';
		},
	};
}
