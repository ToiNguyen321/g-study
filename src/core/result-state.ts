export type CustomError = { code: 'storage'; cause: unknown };

export type ResultState<T, Failure = CustomError> =
  | { kind: 'right'; value: T }
  | { kind: 'left'; error: Failure };
