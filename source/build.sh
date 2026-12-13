#!/bin/sh
# يبني الموقع في مجلد dist
set -e
cd "$(dirname "$0")/.."
npm install --silent esbuild@0.24.0 react@18.3.1 react-dom@18.3.1
npx esbuild source/src/main.tsx --bundle --minify --jsx=automatic --target=es2020 --outfile=dist/app.js --loader:.css=css
cp source/src/*.ts source/src/*.tsx source/src/*.css /dev/null 2>/dev/null || true
echo "خلص البناء"
