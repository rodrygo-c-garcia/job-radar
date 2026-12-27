// Imported before the settings load, so no test can spend the credits of the
// developer. An empty variable wins over the one in his settings file.
process.env.GEMINI_API_KEY = '';
