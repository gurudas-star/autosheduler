# 🚀 Easy Step-by-Step Server Deployment Guide (Docker)

Follow these easy steps to deploy the application on any Linux VPS or Cloud Server (Ubuntu/Debian, Hostinger, AWS, DigitalOcean, Hetzner, etc.).

---

## 📋 Prerequisites
1. A Linux Server with Docker and Docker Compose installed.
   - Install Docker on Ubuntu:
     ```bash
     curl -fsSL https://get.docker.com -o get-docker.sh
     sudo sh get-docker.sh
     ```

---

## ⚡ Method 1: Easy 1-Command Docker Deployment (Recommended)

### Step 1: Upload Code to Server
Clone your git repository or copy the project files to your server directory:
```bash
git clone <your-repository-url> /opt/agencyflow
cd /opt/agencyflow
```

### Step 2: Configure Environment (.env)
Create a `.env` file on the server:
```bash
cp .env.example .env
```

### Step 3: Run Docker Compose
Start all services (Database, Redis, API Backend, Next.js Frontend) in background mode:
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

### Step 4: Run Database Migrations (First Time Only)
Run Prisma schema push to initialize database tables:
```bash
docker compose -f docker-compose.prod.yml exec api npx prisma db push
```

---

## 🌐 Ports & Access Points

| Service | Container Port | Public URL / Access |
|---|---|---|
| **Next.js Web App** | `3000` | `http://<YOUR-SERVER-IP>:3000` |
| **NestJS API Backend** | `4000` | `http://<YOUR-SERVER-IP>:4000` |
| **PostgreSQL 17 DB** | `5432` | Internal / Port 5432 |
| **Redis Cache** | `6379` | Internal / Port 6379 |

---

## 🔒 Optional: Add Nginx & SSL Certificate (HTTPS)

If you have a domain name (e.g. `app.youragency.com`), route traffic through Nginx with free SSL:

### Nginx Site Configuration (`/etc/nginx/sites-available/agencyflow`):
```nginx
server {
    server_name app.youragency.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /api/ {
        proxy_pass http://localhost:4000/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Enable SSL with Certbot:
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d app.youragency.com
```

---

## 🔄 How to Update Code on Server Later
Whenever you push code updates, run this simple command on the server:
```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```
