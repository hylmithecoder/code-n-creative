import { createHash } from 'node:crypto'

// The participant VM image. Kept inline (BuildKit heredocs, no build context) so the
// compiled binary can build it on a fresh VPS without shipping extra files.
export const SANDBOX_DOCKERFILE = `# syntax=docker/dockerfile:1
FROM alpine:3.23
RUN apk add --no-cache bash coreutils nano less mariadb-client mariadb-connector-c \\
      php85 php85-pdo php85-pdo_mysql php85-mysqli php85-mbstring php85-ctype php85-session \\
      php85-tokenizer php85-json php85-openssl php85-iconv php85-pdo_sqlite \\
 && ln -sf /usr/bin/php85 /usr/local/bin/php \\
 && printf '#!/bin/sh\\nexec mariadb "$@"\\n' > /usr/local/bin/mysql && chmod 755 /usr/local/bin/mysql \\
 && adduser -D -u 1000 -s /bin/bash camp
COPY <<'INI' /etc/php85/conf.d/99-camp.ini
memory_limit=128M
max_execution_time=10
display_errors=On
error_reporting=E_ALL
html_errors=Off
allow_url_fopen=Off
INI
# The MySQL server only lives on the internal sandbox network and uses a self-signed cert.
COPY <<'CNF' /etc/my.cnf.d/zz-camp.cnf
[client]
ssl-verify-server-cert=0
CNF
COPY <<'RC' /etc/camp/bashrc
export PS1='\\[\\e[36m\\]camp@vm\\[\\e[0m\\]:\\[\\e[35m\\]\\w\\[\\e[0m\\]\\$ '
alias ll='ls -la'
echo "PHP $(php -r 'echo PHP_VERSION;') · MySQL di host $DB_HOST, database $DB_NAME"
echo "Perintah: php index.php · mysql · php -a · nano <file>"
RC
USER camp
WORKDIR /workspace
`

export const SANDBOX_IMAGE = `codencreatif-sandbox:${createHash('sha256').update(SANDBOX_DOCKERFILE).digest('hex').slice(0, 12)}`
