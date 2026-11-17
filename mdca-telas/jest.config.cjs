module.exports = {
  testEnvironment: "jsdom",
  transform: { "^.+\\.[jt]sx?$": "babel-jest" },
  moduleNameMapper: {
    "\\.(css|svg|jpe?g|png)$": "<rootDir>/tests/asset-stub.cjs",
    // `import.meta` não existe no CommonJS do Jest.
    "^\\./config\\.js$": "<rootDir>/tests/api-config-stub.cjs",
  },
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],
};
