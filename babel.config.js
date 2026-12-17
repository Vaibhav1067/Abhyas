module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Drizzle migrations are .sql files inlined into the bundle as strings.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
