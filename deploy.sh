#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════════
# NaijaPaper API - Production Deployment Script
# ═══════════════════════════════════════════════════════════════════════════════

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
print_header() {
    echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

# Check if .env.production exists
check_env_file() {
    if [ ! -f .env.production ]; then
        print_error ".env.production file not found!"
        print_info "Please create .env.production with your production configuration"
        exit 1
    fi
    print_success ".env.production file found"
}

# Backup current deployment
backup_deployment() {
    print_header "Creating Backup"
    
    BACKUP_DIR="backups/$(date +%Y%m%d_%H%M%S)"
    mkdir -p "$BACKUP_DIR"
    
    if [ -d "dist" ]; then
        cp -r dist "$BACKUP_DIR/"
        print_success "Backed up dist/ to $BACKUP_DIR"
    fi
    
    if [ -f ".env" ]; then
        cp .env "$BACKUP_DIR/"
        print_success "Backed up .env to $BACKUP_DIR"
    fi
}

# Install dependencies
install_dependencies() {
    print_header "Installing Dependencies"
    
    print_info "Running npm ci..."
    npm ci --production=false
    
    print_success "Dependencies installed"
}

# Generate Prisma client
generate_prisma() {
    print_header "Generating Prisma Client"
    
    print_info "Running prisma generate..."
    npx prisma generate
    
    print_success "Prisma client generated"
}

# Build application
build_app() {
    print_header "Building Application"
    
    print_info "Running npm run build..."
    npm run build
    
    print_success "Application built successfully"
}

# Run database migrations
run_migrations() {
    print_header "Running Database Migrations"
    
    print_warning "This will run migrations on production database"
    read -p "Continue? (y/n) " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_info "Running prisma migrate deploy..."
        npx prisma migrate deploy
        
        print_success "Migrations completed"
    else
        print_warning "Skipping migrations"
    fi
}

# Copy production environment
copy_env() {
    print_header "Setting Up Environment"
    
    cp .env.production .env
    print_success "Copied .env.production to .env"
}

# Start/Restart PM2
restart_pm2() {
    print_header "Restarting Application"
    
    if pm2 list | grep -q "naijapaper-api"; then
        print_info "Reloading existing PM2 process..."
        pm2 reload ecosystem.config.js --env production
        print_success "Application reloaded"
    else
        print_info "Starting new PM2 process..."
        pm2 start ecosystem.config.js --env production
        pm2 save
        print_success "Application started"
    fi
}

# Show status
show_status() {
    print_header "Application Status"
    
    pm2 status
    
    echo ""
    print_info "View logs with: pm2 logs naijapaper-api"
    print_info "Monitor with: pm2 monit"
    print_info "Stop with: pm2 stop naijapaper-api"
}

# Main deployment flow
main() {
    print_header "NaijaPaper API - Production Deployment"
    
    echo ""
    print_info "Starting deployment process..."
    echo ""
    
    # Pre-deployment checks
    check_env_file
    
    # Backup
    backup_deployment
    
    # Build process
    install_dependencies
    generate_prisma
    build_app
    
    # Database
    run_migrations
    
    # Environment
    copy_env
    
    # Deploy
    restart_pm2
    
    # Status
    show_status
    
    echo ""
    print_success "Deployment completed successfully! 🚀"
    echo ""
}

# Run main function
main
