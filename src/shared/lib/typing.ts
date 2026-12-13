/* Requires "lib": ["ES2022"] (or newer) in tsconfig for `Error` `cause` support */

export type ErrorLike = {
  name: string;
  message: string;
  code?: string | number | symbol;
  _tag?: unknown;
  cause?: unknown;
};

type Primitive = bigint | number | string | boolean;

/* A type descriptor: a type name like "array" / "Error", or a constructor like `TypeError` */
export type TypeDescriptor = string | Function;

const invalidTarget = (variableName = 'arg'): Error =>
  new Error('`' + variableName + '` is not a valid value', {
    cause: new Error('first argument: `' + variableName + '` is null or undefined'),
  });

/**
 * Asserts that a variable is of a primitive type
 *
 * @param {*} target
 * @returns {Boolean}
 */
export const isPrimitive = (target: unknown): target is Primitive => {
  return ['number', 'boolean', 'string', 'bigint'].includes(typeof target);
};

/**
 * Check if a variable contains a reference type (not a literal)
 *
 * @param {*} variable
 * @returns {Boolean}
 */
export const isNotPrimitive = (variable: unknown): variable is object | Function => {
  return variable !== null && (typeof variable === 'object' || typeof variable === 'function');
};

/**
 * Cast falsy literal back to a boolean
 *
 * @param {*} value
 * @returns {Boolean}
 */
export const asBoolean = (value: boolean | 0 | 1 | null | undefined) => value === true || value === 1;

/**
 * Read a function's name (`displayName` is a non-standard property some tooling sets)
 */
const functionName = (fn: Function): string =>
  fn.name || (fn as Function & { displayName?: string }).displayName || '';

/**
 * Retrieve the name of a types' constructor or up the prototype chain
 *
 * Uses `Object.getPrototypeOf()` instead of `__proto__`: the `__proto__`
 * accessor can be shadowed or polluted (e.g. via `JSON.parse('{"__proto__": ...}')`),
 * `Object.getPrototypeOf()` cannot.
 *
 * @param {Function} type
 * @param {Number} depth - how many steps up the class (`extends`) chain to go
 * @returns {String}
 */
const getNameByChain = (type: Function, depth = 1): string => {
  let current: Function = type;
  let name = functionName(type);

  for (let step = 0; step < depth; step++) {
    const parent: unknown = Object.getPrototypeOf(current);

    /* @INFO: The chain ends at `Function.prototype` (plain functions/classes without `extends`) */
    if (typeof parent !== 'function' || parent === Function.prototype) {
      break;
    }

    current = parent;
    name = functionName(parent) || name;
  }

  return name;
};

/**
 * Get the constructor of a value without trusting a possibly-overwritten
 * own `constructor` property.
 */
const constructorOf = (target: unknown): Function | undefined => {
  if (target === null || target === undefined) {
    return undefined;
  }
  const proto: unknown = Object.getPrototypeOf(Object(target));
  if (proto === null || typeof proto !== 'object' && typeof proto !== 'function') {
    return undefined; /* @INFO: e.g. `Object.create(null)` */
  }
  const ctor: unknown = (proto as { constructor?: unknown }).constructor;
  return typeof ctor === 'function' ? ctor : undefined;
};

/**
 * Check a value's type name (or one of its parent class names)
 * against a type name or constructor
 *
 * @param {*} target
 * @param {Function|String} type
 * @returns {Boolean}
 */
const checkTypeName = (target: unknown, type: TypeDescriptor): boolean => {
  const MAX_DEPTH = 3;
  const expected = (typeof type === 'function' ? functionName(type) : type)
    .trim()
    .toLowerCase();

  if (!expected) {
    return false;
  }

  const typeName = isPrimitive(target)
    ? typeof target
    : Object.prototype.toString.call(target).replace(/^\[object (.+)\]$/, '$1');

  if (typeName.toLowerCase() === expected) {
    return true;
  }

  const ctor = constructorOf(target);

  if (!ctor) {
    return false;
  }

  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    if (getNameByChain(ctor, depth).toLowerCase() === expected) {
      return true;
    }
  }

  return false;
};

/**
 * Match a single value against a single type descriptor
 */
const matchesType = (value: unknown, type: TypeDescriptor): boolean => {
  if (typeof type === 'function') {
    return value instanceof type || checkTypeName(value, type);
  }

  if (typeof type !== 'string') {
    return false;
  }

  const name = type.trim().toLowerCase();

  if (!name) {
    return false;
  }

  if (typeof value === 'number') {
    if (Number.isNaN(value)) {
      return name === 'nan';
    }
    if (name === 'number') {
      return true;
    }
    if (name === 'integer') {
      return Number.isInteger(value);
    }
    if (name === 'float') {
      return Number.isFinite(value) && !Number.isInteger(value);
    }
  }

  return checkTypeName(value, name);
};

/**
 * Confirm the actual type of a variable
 *
 * @param {*} value
 * @param {Array.<String|Function>|String|Function} type
 * @returns {Boolean}
 */
export const strictTypeOf = (
  value: unknown,
  type: TypeDescriptor | ReadonlyArray<TypeDescriptor>
): boolean => {
  if (Array.isArray(type)) {
    return (type as ReadonlyArray<TypeDescriptor>).some((_type) => matchesType(value, _type));
  }

  return matchesType(value, type as TypeDescriptor);
};

/*
    @USAGE:

    const err = new Error("...");

    strictTypeOf(err, [TypeError, RangeError]); // false
    strictTypeOf(err, "Error"); // true
    strictTypeOf(err, "SyntaxError"); // false

    ----------------------------------------------

    strictTypeOf(NaN, "NaN"); // true
    strictTypeOf(12, "NaN"); // false
    strictTypeOf([], "array"); // true
    strictTypeOf([], "object"); // false
    strictTypeOf({}, "object"); // true
    strictTypeOf(12.3, "integer"); // false
    strictTypeOf(12, "number"); // true
    strictTypeOf(null, 'null'); // true
    strictTypeOf(window.localStorage, "Storage"); // true
    strictTypeOf('hello!', 'boolean'); // false
    strictTypeOf(false, "boolean"); // true
    strictTypeOf(12.3, "float"); // true
    strictTypeOf(12.3, "number"); // true
    strictTypeOf(new URL('/', window.location), 'url'); // true
    strictTypeOf(window.location, 'url'); // false
    strictTypeOf(0x35, ['number', 'string']); // true
    strictTypeOf(0x35, ['boolean', 'string']); // false
    strictTypeOf("200,000", ['number', 'string']); // true
*/

/**
 * Turns a variable of any type into a string
 *
 * @throws {Error}
 *
 * @param {*} value
 * @returns {String}
 */
const stringifyValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    throw invalidTarget('value');
  }

  /* @INFO: Primitives (string, number, boolean, bigint, symbol) and functions */
  if (typeof value !== 'object') {
    return String(value);
  }

  /* @INFO: Errors JSON-stringify to "{}", so use their `toString()` instead */
  if (value instanceof Error) {
    return String(value);
  }

  try {
    /* @INFO: Object literals, arrays e.t.c */
    return JSON.stringify(value) ?? String(value);
  } catch (_) {
    /* @INFO: Fallback: circular structures, objects with throwing `toJSON()` e.t.c */
    return String(value);
  }
};

/**
 * Asserts that a variable is either an error
 * or error-like
 *
 * @param {*} target
 * @returns {Boolean}
 */
export const isError = (target: unknown): target is Error | ErrorLike => {
  if (target instanceof Error) {
    return true;
  }

  if (typeof target !== 'object' || target === null) {
    return false;
  }

  const candidate = target as Record<string, unknown>;

  /* @INFO: `ErrorLike` promises a string `name` and `message`, so both are required */
  if (typeof candidate['name'] !== 'string' || typeof candidate['message'] !== 'string') {
    return false;
  }

  const code = candidate['code'];

  return (
    code === undefined ||
    typeof code === 'number' ||
    typeof code === 'string' ||
    typeof code === 'symbol'
  );
};

/**
 * Converts a non-error/non-error-like variable into an error object
 *
 * @throws {Error}
 *
 * @param {*} target
 * @param {Object} config
 * @returns {Error|ErrorLike}
 */
export const normalizeAsError = (
  target: unknown,
  { cause }: { cause?: unknown } = {}
): Error | ErrorLike => {
  if (target === null || target === undefined) {
    throw invalidTarget('target');
  }

  const normalizedCause = isError(cause) ? cause : undefined;

  if (isError(target)) {
    /* @INFO: Only attach a cause when there is one, and never to a frozen/sealed object */
    if (target.cause === undefined && normalizedCause !== undefined && Object.isExtensible(target)) {
      target.cause = normalizedCause;
    }
    return target;
  }

  return isPrimitive(target) || typeof target === 'symbol'
    ? new Error(stringifyValue(target), { cause: normalizedCause })
    : new Error('Something went wrong', { cause: normalizedCause });
};

/**
 * Determine that a function is an `async` function.
 *
 * NOTE: A plain function that merely *returns* a promise cannot be detected
 * without calling it. Code transpiled below ES2017 (async -> generator helpers)
 * is also not detectable.
 *
 * @param callback
 * @returns
 */
export const isAsyncFunction = <T = unknown>(
  callback: unknown
): callback is (...args: any[]) => Promise<T> => {
  if (typeof callback !== 'function') {
    return false;
  }

  const proto: unknown = Object.getPrototypeOf(callback);
  const ctor = (proto as { constructor?: unknown } | null)?.constructor;

  /* @INFO: `AsyncGeneratorFunction` is excluded: it returns an async iterator, not a promise */
  return typeof ctor === 'function' && ctor.name === 'AsyncFunction';
};

/**
 * Determines if an object (or value)
 * is a promise (or a thenable)
 *
 * @param $object
 * @returns
 */
export const isPromise = <T = unknown>($object: unknown): $object is Promise<T> => {
  if ($object === null || (typeof $object !== 'object' && typeof $object !== 'function')) {
    return false;
  }

  return (
    $object instanceof Promise ||
    Object.prototype.toString.call($object) === '[object Promise]' ||
    typeof ($object as { then?: unknown }).then === 'function'
  );
};