package com.gstudy;

import java.io.File;
import java.io.IOException;

/** Checks dictionary paths against OS-owned app directories, including their canonical aliases. */
public final class ManagedDictionaryPaths {
  private ManagedDictionaryPaths() {}

  /** lstat boundary: must detect a dangling symlink without following its target. */
  @FunctionalInterface
  public interface LinkInspector {
    boolean isSymbolicLink(File file) throws IOException;
  }

  /**
   * Allows the named root or one regular child. Parent comes from Android Context;
   * directoryName is an app constant. Android may expose /data/user/0 while Java
   * canonicalizes it to /data/data. Resolve that trusted parent, but reject a
   * symlink replacing the dictionary root, child symlinks, traversal and nesting.
   * allowMissingFile permits a not-yet-created staging file, never a directory.
   */
  public static boolean allows(File parent, String directoryName, String path, boolean allowMissingFile, LinkInspector inspector) {
    try {
      File root = new File(parent, directoryName).getAbsoluteFile();
      File canonicalRoot = new File(parent.getCanonicalFile(), directoryName);
      if (!root.isDirectory() || !root.getCanonicalFile().equals(canonicalRoot)) return false;
      File candidate = new File(path);
      if (!candidate.isAbsolute() || !candidate.getAbsolutePath().equals(path)) return false;
      if (candidate.equals(root) || candidate.equals(canonicalRoot)) {
        return candidate.getCanonicalFile().equals(canonicalRoot);
      }
      File candidateParent = candidate.getParentFile();
      if (!root.equals(candidateParent) && !canonicalRoot.equals(candidateParent)) return false;
      // File.exists() and getCanonicalFile() cannot reliably distinguish an
      // absent staging file from a dangling link. Never follow that link on open.
      if (inspector.isSymbolicLink(candidate)) return false;
      File expected = new File(canonicalRoot, candidate.getName());
      if (!candidate.getCanonicalFile().equals(expected)) return false;
      return candidate.isFile() || (allowMissingFile && !candidate.exists());
    } catch (IOException | SecurityException exception) {
      return false;
    }
  }
}
