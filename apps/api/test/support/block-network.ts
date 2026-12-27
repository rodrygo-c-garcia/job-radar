// Runs before each test file, unit or end-to-end. The sources read the sites
// with fetch, so none can leave the computer.
globalThis.fetch = () =>
  Promise.reject(new Error('The tests never use the network'));
