import { isError, isPrimitive, normalizeAsError } from "./typing";
import type { ErrorLike } from "./typing";
  
  /**
   * Unwraps an Error's cause chain into a flat array.
   */
  function unwrapError(err: unknown): Array<Error | ErrorLike> {
    const chain: Array<Error | ErrorLike> = [];
    const seen = new Set<unknown>();
    let current: unknown = err;
  
    while (isError(current) && !seen.has(current)) {
      seen.add(current);
      chain.push(current);
      /* @HINT: Move to the next error in the chain */
      current = current.cause;
    }
  
    /* @HINT: Handle cases where the last cause is a primitive, not an Error */
    if (isPrimitive(current)) {
      chain.push(normalizeAsError(current));
    }
  
    return chain;
  }
  
  type ErrorClass<T extends Error> = new (...args: any[]) => T;
  
  /**
   * Golang's equivalent of `errors.Is(...)`
   */
  export function is(err: unknown, target: Error | ErrorLike): boolean {
    if (!err) return false;
  
    if (!isError(target)) {
      throw new Error("Check for sentinel failed; reason: ", {
        cause: new Error("second argument `target` is not an error object"),
      });
    }
  
    if (Object.is(err, target)) return true;
  
    /* @HINT: `unwrapError` already walks the whole chain; no recursion needed */
    return unwrapError(err).some((error) => Object.is(error, target));
  }
  
  /**
   * Golang's equivalent of `errors.AsType(...)`
   */
  export function asType<T extends Error>(
    err: unknown,
    targetType: ErrorClass<T>
  ): T | null {
    if (!err) return null;
  
    for (const error of unwrapError(err)) {
      if (error instanceof targetType) {
        return error;
      }
    }
  
    return null;
  }