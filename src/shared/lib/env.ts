export const isCreateReactApp_Context = ({ noStrictEnvCheck = false }) => {
    const hasCRAEnvVarPrefix = (noStrictCheck = false) => Boolean(
        noStrictCheck || (!('env' in import.meta) && Object.keys(process.env).filter((envKey) => envKey.startsWith('REACT_APP_')).length)
    );
    /* @NOTE: Create-React-App is deprecated and out-of-commision however, it may still be necessary to check envs for its' usage */
    /* @NOTE: Also, Create-React-App does support and recognize `import.meta` */
    /* @CHECK: https://www.reddit.com/r/reactjs/comments/1e0wye1/conditionally_use_processenv_or_importmetaenv/ */
    return Boolean(import.meta) && (process && ('env' in process)) && Boolean(process.env.NODE_ENV) && hasCRAEnvVarPrefix(noStrictEnvCheck);
}

export const isViteApp_Context = () => {
    const hasViteEnvVarPrefix = () => Boolean(
        Object.keys(import.meta.env).filter((envKey) => envKey.startsWith('VITE_')).length
    );
    /* @NOTE: Ensuring that Vite is properly setup with well-prefixed env vars */
    /* @CHECK: https://www.reddit.com/r/reactjs/comments/1e0wye1/conditionally_use_processenv_or_importmetaenv/ */
    return Boolean(import.meta) && (('env' in import.meta) && Boolean(import.meta.env.MODE) && hasViteEnvVarPrefix())
};

function isGlobalDefined(name: string): boolean {
    if (typeof globalThis === 'undefined') return false;
    try {
      return (globalThis as unknown as Record<string, unknown>)[name] != null;
    } catch {
      return false; // e.g. a throwing getter on a locked-down global
    }
  }

export const isJestEnv_Capable = ({ noStrictEnvCheck = true }) => {
    /* @ts-ignore */
    const hasJestGlobalDefined = 'jest' in globalThis || typeof jest !== 'undefined';
    const hasJestExpectDefined = 'expect' in globalThis && isGlobalDefined('expect');

    return isCreateReactApp_Context({ noStrictEnvCheck }) && process.env.NODE_ENV === 'test' && hasJestExpectDefined && hasJestGlobalDefined;
};

export const isVitestEnv_Capable = () => {
    return (isViteApp_Context() || (process && ('env' in process))) && (process.env.VITEST || import.meta.env.VITEST);
};