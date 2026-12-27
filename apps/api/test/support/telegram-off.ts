// Imported before the settings load, so no test can write to the chat of the
// developer. An empty variable wins over the one in his settings file.
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHAT_ID = '';
