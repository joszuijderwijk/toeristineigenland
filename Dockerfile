FROM node:24-alpine
WORKDIR /app
COPY package.json server.js ./
COPY publiek ./publiek
RUN mkdir -p /data && chown node:node /data
ENV DATA=/data ADRES=0.0.0.0 POORT=8080 PROXY=1
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s CMD ["node", "-e", "fetch('http://127.0.0.1:8080/gezond').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
