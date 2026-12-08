package com.gstudy;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;

/** Host regression for the production guard; mobile behavior is verified separately on emulator. */
public final class ManagedDictionaryPathsTest {
  private static int checked = 0;

  private static void expect(boolean wanted, File parent, String path, boolean missing) {
    boolean actual = ManagedDictionaryPaths.allows(parent, "gstudy-dictionary", path, missing,
        file -> Files.isSymbolicLink(file.toPath()));
    if (actual != wanted) throw new AssertionError("Unexpected path decision: " + path);
    checked++;
  }

  public static void main(String[] arguments) throws Exception {
    Path temp = Files.createTempDirectory("gstudy-dictionary-paths-").toRealPath();
    try {
      Path parent = Files.createDirectory(temp.resolve("real-parent"));
      Path alias = Files.createSymbolicLink(temp.resolve("alias-parent"), parent);
      Path root = Files.createDirectory(parent.resolve("gstudy-dictionary"));
      Path pack = Files.write(root.resolve("pack.sqlite"), new byte[] {1});
      Path outside = Files.write(temp.resolve("outside.sqlite"), new byte[] {2});
      File trusted = alias.toFile();
      expect(true, trusted, alias.resolve("gstudy-dictionary").toString(), false);
      expect(true, trusted, alias.resolve("gstudy-dictionary/pack.sqlite").toString(), false);
      expect(true, trusted, root.toString(), false);
      expect(true, trusted, pack.toString(), false);
      expect(false, trusted, root.resolve("stage.sqlite").toString(), false);
      expect(true, trusted, root.resolve("stage.sqlite").toString(), true);
      expect(true, trusted, alias.resolve("gstudy-dictionary/stage.sqlite").toString(), true);
      expect(false, trusted, outside.toString(), false);
      expect(false, trusted, "pack.sqlite", false);
      expect(false, trusted, root + "/../gstudy-dictionary/pack.sqlite", false);
      expect(false, trusted, root + "//pack.sqlite", false);
      Path nested = Files.createDirectory(root.resolve("nested"));
      expect(false, trusted, nested.toString(), false);
      expect(false, trusted, nested.toString(), true);
      Path nestedFile = Files.write(nested.resolve("pack.sqlite"), new byte[] {1});
      expect(false, trusted, nestedFile.toString(), false);
      Path externalLink = Files.createSymbolicLink(root.resolve("external.sqlite"), outside);
      expect(false, trusted, externalLink.toString(), false);
      expect(false, trusted, externalLink.toString(), true);
      Path internalLink = Files.createSymbolicLink(root.resolve("internal.sqlite"), pack);
      expect(false, trusted, internalLink.toString(), false);
      Path dangling = Files.createSymbolicLink(root.resolve("dangling.sqlite"), temp.resolve("absent"));
      expect(false, trusted, dangling.toString(), true);
      Path other = Files.createDirectory(temp.resolve("other-parent"));
      Files.createSymbolicLink(other.resolve("gstudy-dictionary"), root);
      expect(false, other.toFile(), other.resolve("gstudy-dictionary/pack.sqlite").toString(), false);
      expect(false, other.toFile(), other.resolve("gstudy-dictionary/stage.sqlite").toString(), true);
      expect(false, temp.toFile(), temp.resolve("gstudy-dictionary").toString(), false);
      System.out.println("Managed dictionary path checks PASS: " + checked);
    } finally {
      try (java.util.stream.Stream<Path> files = Files.walk(temp)) {
        files.sorted(Comparator.reverseOrder()).forEach(path -> {
          try { Files.delete(path); } catch (java.io.IOException error) { throw new RuntimeException(error); }
        });
      }
    }
  }
}
