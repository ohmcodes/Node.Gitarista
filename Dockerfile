# Lean image: only the Node runtime + source (sheets and SoundFonts are committed, so they are already in the source).
# npm packages are NOT installed at build time: the ENTRYPOINT runs deploy/run-steps.sh, which executes the steps in
# deploy/runtime-steps.txt (npm ci --omit=dev ...) and then starts the command. This is what fixed
# "Cannot find package 'dotenv'" when a container started without installing dependencies first.
# Make sure the checkout used for the build has the Git LFS files ("git lfs pull") or the SoundFont banks will be missing.
FROM node:24-alpine
WORKDIR /app
COPY . .
ENV PORT=3020 NODE_ENV=production HTTPS=0
EXPOSE 3020
ENTRYPOINT ["sh", "/app/deploy/run-steps.sh"]
CMD ["node", "server.js"]
