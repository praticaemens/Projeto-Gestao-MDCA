module.exports = {
  testEnvironment: "jsdom",
  transform: { "^.+\\.[jt]sx?$": "babel-jest" },
  moduleNameMapper: {
    "\\.(css|svg|jpe?g|png)$": "<rootDir>/tests/asset-stub.cjs",
  },
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],
};
