const { forwardRef, createElement, useSyncExternalStore } = require('react');
const { StyleSheet: NativeStyleSheet } = require('react-native');

const listeners = new Set();
let themes = {};
let themeName = 'light';
let systemName = 'light';
let adaptive = false;

function notify() {
  listeners.forEach(listener => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return adaptive ? systemName : themeName;
}

const UnistylesRuntime = {
  get themeName() {
    return snapshot();
  },
  get hasAdaptiveThemes() {
    return adaptive;
  },
  setAdaptiveThemes(value) {
    themeName = snapshot();
    adaptive = value;
    notify();
  },
  setTheme(name) {
    if (adaptive || !themes[name]) {
      throw new Error('Select a registered theme in manual mode.');
    }
    themeName = name;
    notify();
  },
};

function useUnistyles() {
  const name = useSyncExternalStore(subscribe, snapshot);
  return { theme: themes[name], rt: UnistylesRuntime };
}

function themedStyle(definition, key) {
  // Read style properties from the current theme when the test renderer inspects them.
  const current = () => definition(themes[snapshot()])[key];
  if (typeof current() === 'function') {
    return (...args) => current()(...args);
  }
  return new Proxy(
    {},
    {
      ownKeys: () => Reflect.ownKeys(current()),
      getOwnPropertyDescriptor: (_, property) =>
        Object.getOwnPropertyDescriptor(current(), property),
      get: (_, property) => current()[property],
    },
  );
}

const StyleSheet = {
  ...NativeStyleSheet,
  configure(config) {
    themes = config.themes;
    adaptive = Boolean(config.settings?.adaptiveThemes);
    themeName = config.settings?.initialTheme ?? 'light';
  },
  create(definition) {
    if (typeof definition !== 'function') {
      return NativeStyleSheet.create(definition);
    }
    return Object.fromEntries(
      Object.keys(definition(themes[snapshot()])).map(key => [
        key,
        themedStyle(definition, key),
      ]),
    );
  },
};

function withUnistyles(Component, mapProps) {
  return forwardRef((props, ref) => {
    const { theme, rt } = useUnistyles();
    return createElement(Component, {
      ...mapProps?.(theme, rt),
      ...props,
      ref,
    });
  });
}

module.exports = {
  StyleSheet,
  UnistylesRuntime,
  useUnistyles,
  withUnistyles,
  setTestSystemTheme(name) {
    systemName = name;
    notify();
  },
};
