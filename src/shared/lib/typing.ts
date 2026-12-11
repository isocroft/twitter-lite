/* Requires "lib": ["ES2022"] (or newer) in tsconfig for `Error` `cause` support */

export type ErrorLike = {
    name: string;
    message: string;
    code?: string | number | symbol;
    _tag?: unknown;
    cause?: unknown;
};
  
type Primitive = bigint | number | string | boolean;

const invalidTarget = (variableName = 'arg'): Error =>
  new Error("`" + variableName+ "` is not a valid value; reason: ", {
    cause: new Error("first argument: `"+variableName+"` is null or undefined"),
  });
  
  /**
   * Asserts that a variable is of a primitive type
   */
export const isPrimitive = (target: unknown): target is Primitive => {
    return ["number", "boolean", "string", "bigint"].includes(typeof target);
  };

/**
 * check if a literal is falsy or not
 */
 const isLiteralFalsey = (variable: unknown): variable is 0 | false | "" => {
    return variable === '' || variable === false || variable === 0
  }
  
  /**
   * check if a variable contains a reference type (not a literal)
   */
export const isNotPrimitive = (arg: unknown): arg is object | Record<string, unknown> | Function => {
    return (typeof arg === 'object' || (Boolean(arg) && typeof arg === 'function')) && !isPrimitive(arg)
  }

  /**
   * 
   * @param value 
   * @returns 
   */
export const asBoolean = (value: boolean | 0 | 1 | null | undefined) => value === true || value === 1;
  
  /**
   * retrieve the name of a types' constructor or up the prototype chain
  */
  const getNameByChain = (_type: Function, depth: number) => {
     if(typeof depth !== 'number'){
        depth = 1;
    }
    let name = _type.name || _type.displayName
    /* @INFO: This line of code can be suceptible to a prototype pollution vulnerability */
    /* @CHECK: https://learn.snyk.io/lesson/prototype-pollution/?ecosystem=javascript */
    const chainList = [(_type.__proto__ && _type.__proto__.prototype)];
    while(Boolean(chainList[0]) 
            && depth !== 0){
         const variable = chainList[0].constructor;
         if(typeof variable !== 'function'){
             break;
         }
         name = variable.name || variable.displayName
         --depth
         chainList.unshift((variable.__proto__ && variable.__proto__.prototype));
    }
    chainList.length = 0
    return name
  }
  
  /**
   * provide the name of primitive and/or reference types
   */
const checkTypeName = (target: unknown, type: Function) => {
    let typeName = ''
    let match = false
    let depth = 0
    const MAX_DEPTH = 3
  
    if(typeof type === 'function'){
      type = (getNameByChain(type, depth)).toLowerCase()
    }
  
    if (isLiteralFalsey(target) || !isNotPrimitive(target)) {
      typeName = typeof target
    } else {
      typeName = (
        Object.prototype.toString.call(target)
      ).replace(/^\[object (.+)\]$/, '$1') 
    }
  
    match = Boolean(typeName.toLowerCase().indexOf(type) + 1)
  
    while(!match){
        ++depth;
        if(depth === MAX_DEPTH){
             break;
        }
        typeName = '' + (target && getNameByChain(
          target.constructor, depth
        ))
        match = Boolean(typeName.toLowerCase().indexOf(type) + 1)
    }
  
    return match;
}
  
  /**
   * get the actual type of a variable
   */
export const strictTypeOf = (value: unknown, type: Function | string[] | string) => {
    let result = false
  
    type = type || []
  
    if (typeof type === 'object') {
      if (typeof type.length !== 'number') {
        return result
      }
  
      let bitPiece = 0;
      let types = [].slice.call(type);
  
      types.forEach(_type => {
        var localResult = false;
  
        if (typeof value === 'number') {
          if (Number.isNaN(value)) {
            localResult = _type.toLowerCase() === "nan";
          } else if (_type.toLowerCase().trim() === 'number') {
            localResult = true;
          } else if (Number.isInteger(value)) {
            localResult = _type.toLowerCase() === "integer";
          }else if (Number.isFinite(value)) {
            localResult = _type.toLowerCase() === "float";
          }
        }
  
        if (typeof _type === 'function') {
            localResult = value instanceof _type
        }
  
        bitPiece |= Number(
          localResult || checkTypeName(
            value,
            typeof _type === 'function' ? _type : _type.toLowerCase()
          )
        )
      })
      result = Boolean(bitPiece)
    } else {
      if (typeof value === 'number') {
        if (Number.isNaN(value)) {
          return type.toLowerCase() === "nan";
        }
        if (type.toLowerCase().trim() === 'number') {
          return true;
        }
        if (Number.isInteger(value)) {
          return type.toLowerCase() === "integer";
        }
        if (Number.isFinite(value)) {
          return type.toLowerCase() === "float";
        }
      }
  
      if (typeof type === 'function') {
        result = value instanceof type
      }
  
      result = result || checkTypeName(
        value,
        typeof type === 'function' ? type : type.toLowerCase()
      )
    }
  
    return result
};


/*
    @USAGE:

    const err = new Error("...");
  
    strictTypeOf(err, [TypeError, RangeError]); // false
    strictTypeOf(err, "Error"); // true
    strictTypeOf(err, SyntaxError); // false

    ----------------------------------------------

    strictTypeOf(NaN, "NaN"); // true
    strictTypeOf(12, "NaN"); // false
    strictTypeOf([], "array"); // true
    strictTypeOf([], "object"); // false
    strictTypeOf({}, "object"); // true
    strictTypeOf(12.3, "integer"); // false
    strictTypeOf(12, "number"); // true
    strictTypeOf(null, 'null'); // true
    strictTypeOf(window.localStorage, Storage); // true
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
 * @param value 
 * @returns 
 */

/* @HINT: A helper function that turns a primitive or reference data type variable to a human-readable string */
const stringifyValue = (value: unknown): string => {
    if (value === null || value === undefined) {
        throw invalidTarget('value');
    }

    if (typeof value !== 'object'
        && typeof value !== 'boolean') {
      /* @INFO: Stringify primitive data types like: number, symbols e.t.c except booleans */
      return String(value);
    }

    if (typeof value === "string") {
        return value;
    }
  
    try {
      if (value instanceof Error) {
        throw new Error('do not JSON stringify');
      }
      /* @INFO: Stringify booleans and other reference ddata types likes: object literals, array e.t.c */
      /* @HINT: `JSON.stringify` returns `undefined` for functions/symbols */
      return JSON.stringify(value) ?? String(value);
    } catch (_) {
      /* @INFO: Fallback: stringify error objects */
      return String(value);
    }
};

  
/**
   * Asserts that a variable is either an error or error-like
   */
export const isError = (target: unknown): target is Error | ErrorLike => {
    if (target instanceof Error) {
      return true;
    }
  
    if (typeof target !== "object" || target === null) {
      return false;
    }
  
    const candidate = target as Record<string, unknown>;
  
    if (
      !("name" in candidate) ||
      !("message" in candidate)
    ) {
      return false;
    }
  
    return (
      typeof candidate["code"] === "number" ||
      typeof candidate["code"] === "string" ||
      typeof candidate["code"] === "symbol" ||
      Boolean(candidate["_tag"]) ||
      (typeof candidate["name"] === "string" &&
        typeof candidate["message"] === "string")
    );
  };

  
  /**
   * Converts a non-error/non-error-like variable into an error object
   *
   * @throws {Error}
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
      if (!target.cause) {
        target.cause = normalizedCause;
      }
      return target;
    }
  
    return isPrimitive(target)
      ? new Error(stringifyValue(target), { cause: normalizedCause })
      : new Error("Something went wrong", { cause: normalizedCause });
  };

  
  /**
   * 
   * @param callback 
   * @returns 
   */
  /* @HINT: Determine if a callback function is an `async` function */
export const isAsyncFunction = <T>(callback: Function): callback is ((...args: Parameters<typeof callback>) => Promise<T>)  => {
    if (typeof callback !== 'function') {
      return false
    }
    const $string = callback.toString().trim()
    return Boolean(
      $string.match(/^async /)
        || callback.constructor.name === 'AsyncFunction'
          /* eslint-disable-next-line */
          || callback.__proto__.constructor.name === 'AsyncFunction'
    )
  };
  
  /**
   * 
   * @param $object 
   * @returns 
   */
  /* @HINT: A helper function that determines if an object (or value) is a promise */
export const isPromise = <T>($object: unknown): $object is Promise<T> => {
    if (
      typeof $object === 'undefined' ||
      $object === null ||
      !($object instanceof Object)
    ) {
      return false;
    }
  
    return Boolean(
      typeof $object.then === 'function' ||
        Object.prototype.toString.call($object) === '[object Promise]'
    );
  };