# universal-translator: the CLI and the HTTP translation API in one image.
# docker build -t universal-translator .
# docker run --rm -p 8080:8080 universal-translator            # serve the API
# docker run --rm -i universal-translator translate javascript python - < app.js
# docker run --rm -i universal-translator live - < edit.json
# docker run --rm -i universal-translator execute python - < app.py
# docker run --rm -i universal-translator simplify graphql - < query.graphql
FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY bin ./bin
COPY common-library ./common-library
COPY js/src ./js/src
COPY vendor/meta-language-grammar ./vendor/meta-language-grammar
COPY scripts/update-meta-grammar.mjs scripts/github-api.mjs ./scripts/
RUN node scripts/update-meta-grammar.mjs
COPY data ./data
USER node
EXPOSE 8080
ENTRYPOINT ["node", "bin/universal-translator.js"]
CMD ["serve", "--port", "8080"]
