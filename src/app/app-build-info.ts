import { createContext, useContext } from 'react';

export type AppBuildInfo = { version?: string; build?: string };

/** Native launch properties reflect the installed build, independently of the JS bundle. */
export const AppBuildInfoContext = createContext<AppBuildInfo | undefined>(
  undefined,
);

export function useAppBuildInfo() {
  return useContext(AppBuildInfoContext);
}
