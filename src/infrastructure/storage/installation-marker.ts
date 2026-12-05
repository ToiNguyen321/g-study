/** A marker separate from SQLite, used together with database state to detect a new installation. */
export type InstallationMarker = {
  exists(): Promise<boolean>;
  ensure(): Promise<void>;
};

/** Stores only a fixed marker, without user data, in the app-private documents directory. */
export const installationMarker: InstallationMarker = {
  async exists() {
    const fs = await import('react-native-fs');
    return fs.exists(`${fs.DocumentDirectoryPath}/.gstudy-installation`);
  },
  async ensure() {
    const fs = await import('react-native-fs');
    const path = `${fs.DocumentDirectoryPath}/.gstudy-installation`;
    if (!(await fs.exists(path))) await fs.writeFile(path, '1', 'utf8');
  },
};
