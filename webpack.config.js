const path = require('node:path');
const fs = require('node:fs');
const CopyPlugin = require('copy-webpack-plugin');
const { bundleLab } = require('./scripts/build-lab.cjs');
const { minifyAsset } = require('./scripts/minify-assets.cjs');
const site = require('./scripts/bundle-site.cjs');

module.exports = (_env, argv) => {
  const development = argv.mode === 'development';
  const source = path.resolve(__dirname, 'src');

  return {
    // Serve browser modules directly; only the development client is bundled.
    // Only the development server's live-reload client needs bundling.
    entry: development ? { 'dev-server': './scripts/dev-client.js' } : {},
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: '_dev/[name].js',
      clean: true
    },
    optimization: { minimize: false },
    devServer: {
      host: 'localhost',
      port: 8080,
      static: [
        { directory: source, watch: true }
      ],
      watchFiles: ['src/**/*'],
      hot: false,
      liveReload: true
    },
    plugins: [
      { apply(compiler) {
        if (!development) compiler.hooks.beforeRun.tap('CleanProductionOutput', () => {
          // Remove stale hidden files left by previous versions of the site too.
          fs.rmSync(path.resolve(__dirname, 'dist'), { recursive: true, force: true });
        });
        compiler.hooks.thisCompilation.tap('ComponentLab', compilation => {
          compilation.hooks.processAssets.tap({ name: 'ComponentLab', stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL }, () => {
            const result = bundleLab(development);
            compilation.emitAsset('lab/app.js', new compiler.webpack.sources.RawSource(Buffer.from(result.outputFiles[0].contents)));
            for (const input of Object.keys(result.metafile.inputs)) compilation.fileDependencies.add(path.resolve(__dirname, input));
            if (!development) {
              const scripts = site.siteScripts(page => fs.readFileSync(path.join(source, page), 'utf8'));
              compilation.emitAsset(site.bundlePath, new compiler.webpack.sources.RawSource(site.bundleSite(source, scripts)));
            }
          });
        });
      } },
      new CopyPlugin({
        patterns: [
          {
            from: source,
            to: '.',
            globOptions: { ignore: ['**/.DS_Store'] },
            transform: {
              transformer: (content, resourcePath) => {
                if (!development && ['.htaccess', 'robots.txt'].some(name => resourcePath === path.join(source, name))) {
                  return fs.readFileSync(path.join(__dirname, 'config/production', path.basename(resourcePath)));
                }
                if (!development && site.pages.some(page => resourcePath === path.join(source, page))) {
                  return site.bundlePage(content.toString());
                }
                if (!development || resourcePath !== path.join(source, 'index.html')) {
                  return development ? content : minifyAsset(content, resourcePath);
                }
                return content.toString().replace(
                  '</body>',
                  '<script src="/_dev/dev-server.js"></script>\n</body>'
                );
              }
            }
          }
        ]
      })
    ],
    // Static files are copied without bundle-size budgets.
    performance: false
  };
};
