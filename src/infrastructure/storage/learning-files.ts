/** Lazy native filesystem boundary: importing the local app never initializes RNFS or waits for network. */
export const loadLearningFileSystem = () => import('react-native-fs');
export async function learningFreeBytes() {
  return (await (await loadLearningFileSystem()).getFSInfo()).freeSpace;
}
