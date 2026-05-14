#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════════
# NaijaPaper API - First-Time Production Setup Script
# ═══════════════════════════════════════════════════════════════════════════════

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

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

# Check Node.js version
check_node() {
    print_header "Checking Node.js Version"
    
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed"
        print_info "Please install Node.js 18+ from https://nodejs.org"
        exit 1
    fi
    
    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        print_error "Node.js version must be 18 or higher (current: $(node -v))"
        exit 1
    fi
    
    print_success "Node.js $(node -v) detected"
}

# Check npm
check_npm() {
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed"
        exit 1
    fi
    
    print_success "npm $(npm -v) detected"
}

# Install PM2
install_pm2() {
    print_header "Installing PM2"
    
    if command -v pm2 &> /dev/null; then
        print_success "PM2 already installed ($(pm2 -v))"
    else
        print_info "Installing PM2 globally..."
        npm install -g pm2
        print_success "PM2 installed"
    fi
}

# Test database connection
test_database() {
    print_header "Testing Database Connection"
    
    print_info "Testing PostgreSQL connection..."
    
    if command -v psql &> /dev/null; then
        if psql "postgres://pxxluser_mozq5k8r0c9a0dd:e4420e198d3d60f5c86f972fdc016136b812e79e44992ee14d05facbc2020587@db.pxxl.pro:52602/pxxldb_mozq5k8r2e5407e" -c "SELECT version();" &> /dev/null; then
            print_success "PostgreSQL connection successful"
        else
            print_warning "Could not connect to PostgreSQL (psql might not be installed)"
            print_info "Connection will be tested when application starts"
        fi
    else
        print_warning "psql not found - skipping database test"
        print_info "Install postgresql-client to test connections"
    fi
}

# Test Redis connection
test_redis() {
    print_header "Testing Redis Connection"
    
    print_info "Testing Redis connection..."
    
    if command -v redis-cli &> /dev/null; then
        if redis-cli -h db.pxxl.pro -p 41802 -a 136368f7b7f808ed16424c77d5f615a6bbdf1c1a64a192eb7d54aa5e8cc52488 PING &> /dev/null; then
            print_success "Redis connection successful"
        else
            print_warning "Could not connect to Redis"
        fi
    else
        print_warning "redis-cli not found - skipping Redis test"
        print_info "Install redis-tools to test connections"
    fi
}

# Generate JWT secrets
generate_secrets() {
    print_header "Generating JWT Secrets"
    
    print_info "Generating new JWT secrets..."
    
    JWT_ACCESS=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")
    JWT_REFRESH=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")
    
    echo ""
    print_success "New JWT secrets generated:"
    echo ""
    echo "JWT_ACCESS_SECRET=$JWT_ACCESS"
    echo "JWT_REFRESH_SECRET=$JWT_REFRESH"
    echo ""
    print_warning "⚠️  IMPORTANT: Update these in your .env.production file!"
    echo ""
    
    read -p "Press Enter to continue..."
}

# Create necessary directories
create_directories() {
    print_header "Creating Directories"
    
    mkdir -p logs
    mkdir -p backups
    mkdir -p uploads
    
    print_success "Directories created"
}

# Setup environment file
setup_env() {
    print_header "Setting Up Environment File"
    
    if [ -f .env.production ]; then
        print_success ".env.production already exists"
        
        read -p "Do you want to review/edit it? (y/n) " -n 1 -r
        echo
        
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            ${EDITOR:-nano} .env.production
        fi
    else
        print_error ".env.production not found!"
        print_info "Please create .env.production with your configuration"
        exit 1
    fi
}

# Install dependencies
install_deps() {
    print_header "Installing Dependencies"
    
    print_info "Running npm ci..."
    npm ci --production=false
    
    print_success "Dependencies installed"
}

# Setup Prisma
setup_prisma() {
    print_header "Setting Up Prisma"
    
    print_info "Generating Prisma client..."
    npx prisma generate
    
    print_success "Prisma client generated"
    
    echo ""
    print_warning "Database migrations will be run during deployment"
    print_info "Run './deploy.sh' to deploy the application"
}

# Make scripts executable
make_executable() {
    print_header "Making Scripts Executable"
    
    chmod +x deploy.sh
    chmod +x setup-production.sh
    
    print_success "Scripts are now executable"
}

# Show next steps
show_next_steps() {
    print_header "Setup Complete! 🎉"
    
    echo ""
    print_info "Next steps:"
    echo ""
    echo "  1. Update .env.production with your API keys:"
    echo "     - TERMII_API_KEY (for SMS OTP)"
    echo "     - PAYSTACK_SECRET_KEY (for payments)"
    echo "     - FIREBASE credentials (for push notifications)"
    echo "     - CLOUDFLARE R2 credentials (for file storage)"
    echo "     - JWT secrets (generated above)"
    echo ""
    echo "  2. Review the configuration:"
    echo "     nano .env.production"
    echo ""
    echo "  3. Deploy the application:"
    echo "     ./deploy.sh"
    echo ""
    echo "  4. Check application status:"
    echo "     pm2 status"
    echo "     pm2 logs naijapaper-api"
    echo ""
    print_success "Setup completed successfully!"
    echo ""
}

# Main setup flow
main() {
    print_header "NaijaPaper API - First-Time Production Setup"
    
    echo ""
    print_info "This script will set up your production environment"
    echo ""
    
    # System checks
    check_node
    check_npm
    install_pm2
    
    # Connection tests
    test_database
    test_redis
    
    # Setup
    create_directories
    generate_secrets
    setup_env
    install_deps
    setup_prisma
    make_executable
    
    # Done
    show_next_steps
}

# Run main function
main
