FROM node:24-alpine AS build
RUN npm install --global pnpm@12.29.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY apps/web apps/web
RUN pnpm --filter @job-radar/web build

FROM nginxinc/nginx-unprivileged:1.30-alpine
# The one of the image answers to any name. Without ours, nothing must answer.
RUN rm /etc/nginx/conf.d/default.conf
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
# The variables of nginx, such as $uri, stay as they are.
ENV PUBLIC_HOST="" NGINX_ENVSUBST_FILTER="^PUBLIC_HOST$"
# The image runs it before it fills in the template, and stops if it fails. The
# value goes into the configuration of nginx, so it can only be a full name: a
# wildcard, a regex or a semicolon would open the panel to other names.
COPY --chmod=755 <<'EOF' /docker-entrypoint.d/05-check-public-host.sh
#!/bin/sh
LC_ALL=C
label='[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?'
last_label='[A-Za-z]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?'

is_full_name() {
  # First the characters, because grep looks at each line apart.
  case $1 in
    *[!A-Za-z0-9.-]*) return 1 ;;
  esac
  [ "${#1}" -le 253 ] &&
    printf '%s\n' "$1" | grep -Eq "^($label\.)+$last_label\$"
}

if [ -n "$PUBLIC_HOST" ] && ! is_full_name "$PUBLIC_HOST"; then
  # Without the value, which could be a secret in the wrong line.
  echo 'PUBLIC_HOST is wrong, so the panel does not start. It must be one full name, such as radar.example.com, without https://, port, spaces nor symbols. Leave it empty to use the panel only on this computer.' >&2
  exit 1
fi
EOF
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
