import { connect } from "../db/client";
import { type Container, createContainer } from "./container";
import { type AppConfig, readConfig } from "./env";

interface Runtime {
  readonly config: AppConfig;
  readonly container: Container;
}

const cache = globalThis as typeof globalThis & { __passRuntime?: Runtime };

export const getRuntime = (): Runtime => {
  if (!cache.__passRuntime) {
    const config = readConfig();
    cache.__passRuntime = { config, container: createContainer(connect(config.database).db) };
  }
  return cache.__passRuntime;
};
