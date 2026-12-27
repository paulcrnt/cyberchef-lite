FROM nginx:alpine

LABEL org.opencontainers.image.source="https://github.com/paulcrnt/cyberchef-lite"
LABEL org.opencontainers.image.description="CyberChef Lite — Offline data encoding, hashing, parsing & transformation workbench"

# Remove default nginx static files
RUN rm -rf /usr/share/nginx/html/*

# Copy CyberChef Lite static files
COPY index.html styles.css operations.js app.js /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
