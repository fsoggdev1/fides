# Privacy Center IP Address Deployment Guide

This guide covers deploying the Fides Privacy Center with IP address support in production environments.

## Pre-Deployment Checklist

### 1. Network Configuration
- [ ] Identify all IP addresses that will access the Privacy Center
- [ ] Ensure port 8080 (Fides API) is accessible from Privacy Center host
- [ ] Verify firewall rules allow necessary traffic
- [ ] Configure load balancer (if applicable) to preserve host headers

### 2. Security Considerations
- [ ] Review CORS origins list for security implications
- [ ] Consider implementing host header validation
- [ ] Plan for HTTPS deployment (recommended for production)
- [ ] Review cookie security settings

### 3. Build Requirements
- [ ] Ensure fides-js library includes IP address cookie handling
- [ ] Verify dynamic host parsing is implemented
- [ ] Test with target IP addresses in staging environment

## Deployment Steps

### Step 1: Configure CORS Origins

Edit `.fides/fides.toml` to include all IP addresses that will access the Privacy Center:

```toml
[security]
cors_origins = [
  # Development origins
  "http://localhost:3000",
  "http://localhost:3001",
  
  # Production IP addresses
  "http://10.0.1.100:3001",    # Internal network
  "http://203.0.113.10:3001",  # External IP
  "https://10.0.1.100:3001",   # HTTPS internal
  "https://203.0.113.10:3001", # HTTPS external
  
  # Load balancer IPs (if applicable)
  "http://192.168.1.50:3001",
  "https://192.168.1.50:3001"
]
```

### Step 2: Environment Configuration

Ensure dynamic host parsing is enabled by NOT setting the explicit API URL:

```bash
# In .env file, comment out or remove:
# FIDES_PRIVACY_CENTER__FIDES_API_URL=http://localhost:8080/api/v1

# This allows dynamic host parsing to work
```

### Step 3: Build and Deploy

```bash
# Build fides-js library with IP address support
sudo docker exec fides-fides-pc-1 sh -c "cd /fides/clients/fides-js && npm run build"

# Restart services to apply configuration
sudo docker restart fides fides-fides-pc-1

# Wait for services to be ready
sleep 30
```

### Step 4: Verification

Test each IP address that will be used:

```bash
# Test API URL construction
curl -s "http://YOUR_PRODUCTION_IP:3001/api/fides-js" | jq '.fidesApiUrl'

# Test CORS configuration
curl -s -H "Origin: http://YOUR_PRODUCTION_IP:3001" \
     -X GET http://YOUR_PRODUCTION_IP:8080/api/v1/health

# Test consent request endpoint
curl -s -H "Origin: http://YOUR_PRODUCTION_IP:3001" \
     -H "Content-Type: application/json" \
     -X POST -d '{"identity":{"email":"test@example.com"}}' \
     http://YOUR_PRODUCTION_IP:8080/api/v1/consent-request
```

## Production Configurations

### HTTPS Deployment

For HTTPS deployments, update the dynamic URL construction:

**File**: `clients/privacy-center/app/server-environment.ts`

```typescript
export const getClientSettings = (requestHost?: string, protocol?: string): PrivacyCenterClientSettings => {
  const settings = loadEnvironmentVariables();

  let fidesApiUrl = settings.FIDES_API_URL;
  if (requestHost && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL) {
    const hostname = requestHost.split(':')[0];
    const apiProtocol = protocol || 'http'; // Default to http, override for https
    fidesApiUrl = `${apiProtocol}://${hostname}:8080/api/v1`;
  }

  return { FIDES_API_URL: fidesApiUrl, /* ... */ };
};
```

### Load Balancer Configuration

When deploying behind a load balancer:

1. **Preserve Original Host Header**
   ```nginx
   # Nginx configuration
   proxy_set_header Host $host;
   proxy_set_header X-Forwarded-Host $host;
   proxy_set_header X-Forwarded-Proto $scheme;
   ```

2. **Update CORS for Load Balancer IP**
   ```toml
   cors_origins = [
     "http://LOAD_BALANCER_IP:3001",
     "https://LOAD_BALANCER_IP:3001"
   ]
   ```

### Docker Compose Production

Example production `docker-compose.yml`:

```yaml
version: '3.8'
services:
  fides:
    image: ethyca/fides:latest
    ports:
      - "0.0.0.0:8080:8080"  # Bind to all interfaces
    volumes:
      - ./.fides:/fides/.fides
    environment:
      - FIDES__SECURITY__CORS_ORIGINS=["http://10.0.1.100:3001","https://10.0.1.100:3001"]
    
  fides-pc:
    image: ethyca/fides-privacy-center:latest
    ports:
      - "0.0.0.0:3001:3001"  # Bind to all interfaces
    depends_on:
      - fides
    environment:
      - NODE_ENV=production
```

## Security Hardening

### 1. Host Header Validation

Implement host header validation to prevent host header injection:

```typescript
const allowedHosts = [
  'localhost',
  '10.0.1.100',
  '203.0.113.10',
  'your-domain.com'
];

const hostname = requestHost ? requestHost.split(':')[0] : null;
if (hostname && !allowedHosts.includes(hostname)) {
  // Log security event and use default URL
  console.warn(`Rejected host header: ${hostname}`);
  fidesApiUrl = settings.FIDES_API_URL;
}
```

### 2. CORS Origin Validation

Regularly audit CORS origins to ensure only necessary IPs are included:

```bash
# Review current CORS configuration
grep -A 10 cors_origins .fides/fides.toml

# Remove unused IP addresses
# Add new IP addresses only when needed
```

### 3. Cookie Security

For production deployments, consider additional cookie security:

```typescript
// In fides-js cookie.ts, add security flags for production
const cookieOptions = {
  path: "/",
  expires: CONSENT_COOKIE_MAX_AGE_DAYS,
  secure: window.location.protocol === 'https:', // HTTPS only
  sameSite: 'strict' as const, // CSRF protection
};
```

## Monitoring and Maintenance

### Health Checks

Implement health checks for both services:

```bash
#!/bin/bash
# health-check.sh

# Check Privacy Center
PC_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://YOUR_IP:3001)
if [ "$PC_STATUS" != "200" ]; then
  echo "Privacy Center health check failed: $PC_STATUS"
  exit 1
fi

# Check Fides API
API_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://YOUR_IP:8080/health)
if [ "$API_STATUS" != "200" ]; then
  echo "Fides API health check failed: $API_STATUS"
  exit 1
fi

echo "All services healthy"
```

### Log Monitoring

Monitor logs for CORS and cookie issues:

```bash
# Monitor CORS errors
sudo docker logs fides 2>&1 | grep -i cors

# Monitor cookie rejection errors
sudo docker logs fides-fides-pc-1 2>&1 | grep -i "cookie.*rejected"

# Monitor host header issues
sudo docker logs fides-fides-pc-1 2>&1 | grep -i "host.*header"
```

## Best Practices

1. **Test in Staging First** - Always test IP address configurations in a staging environment
2. **Gradual Rollout** - Add IP addresses incrementally rather than all at once
3. **Monitor Closely** - Watch logs and metrics closely after deployment
4. **Document Changes** - Keep records of all IP addresses and their purposes
5. **Regular Audits** - Periodically review and clean up unused CORS origins
6. **Security Reviews** - Regular security assessments of IP-based deployments
