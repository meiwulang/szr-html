const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  entry: './main.js',
  output: {
    filename: '[name].[contenthash].js',
    chunkFilename: '[name].[contenthash].chunk.js',
    path: path.resolve(__dirname, 'dist'),
    clean: true
  },
  mode: 'production',
  // Configure webpack performance settings
  performance: {
    // Disable performance hints for assets (we expect large media files)
    hints: false,
    // Set higher limits for entry points
    maxEntrypointSize: 512000, // 512 KB
    maxAssetSize: 512000, // 512 KB
    // Asset filter function to exclude expected large files from warnings
    assetFilter: function(assetFilename) {
      // Exclude media files, fonts, and AI models from size warnings
      const excludedExtensions = [
        '.mp4', '.mp3', '.wav', '.avi', '.mov',
        '.otf', '.ttf', '.woff', '.woff2',
        '.ico', '.png', '.jpg', '.jpeg', '.gif',
        '.model', '.shard', '.bin'
      ];
      
      const shouldExclude = excludedExtensions.some(ext => 
        assetFilename.toLowerCase().endsWith(ext)
      );
      
      // Also exclude specific vendor libraries that are expected to be large
      const excludedPaths = [
        'face-api.js',
        'pinyin-pro.min.js',
        'ort.js',
        'bundle.js' // Our main bundle
      ];
      
      const shouldExcludePath = excludedPaths.some(path => 
        assetFilename.includes(path)
      );
      
      return !shouldExclude && !shouldExcludePath;
    }
  },
  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['@babel/preset-env']
          }
        }
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      },
      {
        test: /\.(png|svg|jpg|jpeg|gif|mp3|mp4|wav)$/i,
        type: 'asset/resource',
        generator: {
          filename: 'assets/[name].[hash][ext]'
        }
      },
      // Optimize font loading
      {
        test: /\.(otf|ttf|woff|woff2)$/i,
        type: 'asset/resource',
        generator: {
          filename: 'fonts/[name].[hash][ext]'
        }
      }
    ]
  },
  // Add optimization for code splitting
  optimization: {
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        // Vendor chunk for third-party libraries
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendors',
          chunks: 'all',
          priority: 10
        },
        // Common chunk for shared modules
        common: {
          name: 'common',
          minChunks: 2,
          chunks: 'all',
          priority: 5,
          reuseExistingChunk: true
        },
        // Face API specific chunk
        faceapi: {
          test: /[\\/]face-api[\\/]/,
          name: 'face-api',
          chunks: 'all',
          priority: 15
        },
        // Audio processing chunk
        audio: {
          test: /[\\/]audio[\\/]/,
          name: 'audio',
          chunks: 'all',
          priority: 15
        }
      }
    },
    // Generate runtime chunk to avoid duplication
    runtimeChunk: {
      name: 'runtime'
    }
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './index.html'
    }),
    new CopyPlugin({
      patterns: [
        { from: "static", to: "static" },
        { from: "vendors", to: "vendors" },
        { from: "config.js", to: "config.js" },
        { from: "favicon.ico", to: "favicon.ico" },
        { from: "js/fix", to: "js/fix" },
      ],
    }),
  ],
  devServer: {
    static: './dist',
    hot: true
  }
};