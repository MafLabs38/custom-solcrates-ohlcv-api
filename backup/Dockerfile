FROM alpine:3.24

# Installation des dépendances
RUN apk upgrade --no-cache && apk add --no-cache \
    bash \
    curl \
    sqlite \
    tar \
    gzip \
    tzdata \
    && rm -rf /var/cache/apk/*

# Installer InfluxDB CLI pour les backups (archive vérifiée : sa somme de contrôle est épinglée)
ARG INFLUX_CLI_VERSION=2.9.1
ARG INFLUX_CLI_SHA256=8501ea75d1d48e9c2574d5bf8d24efa4238f23dd1b6dce65ba60be850f2f4b63
RUN archive="influxdb2-client-${INFLUX_CLI_VERSION}-linux-amd64.tar.gz" && \
    wget -q -O /tmp/influx.tar.gz "https://dl.influxdata.com/influxdb/releases/${archive}" && \
    echo "${INFLUX_CLI_SHA256}  /tmp/influx.tar.gz" | sha256sum -c - && \
    tar -xzf /tmp/influx.tar.gz -C /tmp && \
    find /tmp -name influx -type f -exec mv {} /usr/local/bin/influx \; && \
    chmod +x /usr/local/bin/influx && \
    rm -rf /tmp/*

# Configurer le timezone
ENV TZ=Europe/Paris
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

# Créer les répertoires
RUN mkdir -p /backups/influxdb /backups/sqlite /scripts

# Copier le script de backup
COPY backup.sh /scripts/backup.sh
RUN chmod +x /scripts/backup.sh

# Créer un fichier crontab pour exécuter le backup quotidiennement à 2h du matin
RUN echo "0 2 * * * /scripts/backup.sh >> /var/log/backup.log 2>&1" > /etc/crontabs/root

# Script d'entrée pour lancer cron et faire un premier backup
COPY entrypoint.sh /scripts/entrypoint.sh
RUN chmod +x /scripts/entrypoint.sh

WORKDIR /scripts

CMD ["/scripts/entrypoint.sh"]

