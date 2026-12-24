FROM node:22-bookworm-slim AS ui
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM maven:3.9.11-eclipse-temurin-21 AS server
WORKDIR /build/backend
COPY backend/pom.xml .
COPY backend/src/ ./src/
COPY --from=ui /build/frontend/dist/ /build/frontend/dist/
RUN mvn -B -ntp -Pwith-ui package

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=server /build/backend/target/relay.jar /app/relay.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/relay.jar"]
