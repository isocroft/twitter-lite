import axios from "axios";
import AxiosMockAdapter from "axios-mock-adapter";

import { REMOTE_API_BASE_URL, REMOTE_API_TIMEOUT_SECONDS } from "../config/constants";

import type { AxiosError, AxiosResponse, AxiosRequestConfig } from "axios";
import type { TServerResponse } from "../types/models";

export type { AxiosError };

export interface OptionsArgs<BodyType, ParamType = unknown> {
  body?: BodyType;
  headers?: { [key: string]: string };
  params?: ParamType;
  isFormData?: boolean;
  [optionKey: string]: unknown;
}

type HttpMethod = "GET" | "PATCH" | "POST" | "PUT" | "DELETE" | "HEAD";

const $axios = axios.create({
  baseURL: REMOTE_API_BASE_URL,
  /* @INFO: `REMOTE_API_TIMEOUT_SECONDS` is in seconds, Axios expects milliseconds */
  timeout: REMOTE_API_TIMEOUT_SECONDS * 1000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * @INFO: Cookie-based JWT mode needs `withCredentials`; storage-based mode does not.
 * Called by the auth layer once it knows which mode is in use.
 */
export function setAxiosWithCredentials(enabled: boolean) {
  $axios.defaults.withCredentials = enabled;
}

/**
 * @INFO: For axios v1.x.x & axios-mock-adapter v2.x.x
 * `new AxiosMockAdapter($axios)` swaps the instance adapter; `restore()` puts the original one back.
 */
let activeAxiosMock: AxiosMockAdapter | undefined;

function setAxiosMock(enabled: boolean) {
  if (enabled) {
    activeAxiosMock ??= new AxiosMockAdapter($axios, { delayResponse: 250 });
  } else if (activeAxiosMock) {
    activeAxiosMock.restore();
    activeAxiosMock = undefined;
  }
  return activeAxiosMock;
}

/**
 * - `overwriteMock: true`  -> switches mocking ON (driven by `VITE_DEV_ENV_PATCH === "on"` / test mode).
 * - `VITE_DEV_ENV_PATCH === "off"` only applies in PRODUCTION, where it keeps mocking OFF.
 * - otherwise it plainly toggles mocking on/off.
 */
export function toggleAxiosMockAdapter({ overwriteMock = false }: { overwriteMock?: boolean } = {}) {
  if (overwriteMock) {
    return setAxiosMock(true);
  }

  if (import.meta.env.PROD && import.meta.env.VITE_DEV_ENV_PATCH === "off") {
    return setAxiosMock(false);
  }

  return setAxiosMock(activeAxiosMock === undefined);
}

export const getAxiosMock = () => activeAxiosMock;

export const isApiMocked = import.meta.env.MODE === "test" || import.meta.env.VITE_DEV_ENV_PATCH === "on";

const $axiosMock: AxiosMockAdapter | undefined = isApiMocked
  ? toggleAxiosMockAdapter({ overwriteMock: true })
  : undefined;

async function axiosClientWrapper<
  ResponseType extends object = Record<string, unknown>,
  BodyType = unknown,
  ParamType = unknown,
  MessageType = string
>(
  endpoint: string,
  method: HttpMethod,
  {
    body,
    headers: customHeaders,
    params,
    isFormData,
    ...customConfig
  }: OptionsArgs<BodyType, ParamType> = {}
): Promise<TServerResponse<ResponseType, MessageType>> {
  const headers: Record<string, string> = { ...customHeaders };

  if (method === "POST" || method === "PUT" || method === "PATCH") {
    headers["Content-Type"] = customHeaders?.["Content-Type"] ?? (isFormData ? "multipart/form-data" : "application/json");
  }

  const options = {
    ...customConfig,
    url: endpoint,
    method,
    headers,
  } as AxiosRequestConfig<BodyType>;

  if (body !== undefined) {
    options.data = body;
  }

  if (params !== undefined) {
    options.params = params;
  }

  const { data } = await $axios.request<
    TServerResponse<ResponseType, MessageType>,
    AxiosResponse<TServerResponse<ResponseType, MessageType>>,
    BodyType
  >(options);

  if (data?.error) {
    throw new Error(`server signalled failure; reason: ${data.error}`);
  }

  return data;
}

export default $axios;

export {
  $axiosMock,
  axiosClientWrapper as $client
};
