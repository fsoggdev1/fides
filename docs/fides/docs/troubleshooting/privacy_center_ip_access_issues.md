# Privacy Center IP Access Troubleshooting Guide

This guide helps diagnose and resolve issues when accessing the Fides Privacy Center via IP addresses.

## Common Issues and Solutions

### 1. CORS (Cross-Origin Resource Sharing) Errors

#### Symptoms
```
Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://10.162.0.9:8080/api/v1/consent-request. (Reason: CORS request did not succeed). Status code: (null).
```

#### Root Cause
The Fides API is not configured to accept requests from the IP address being used to access the Privacy Center.

#### Solution
1. **Add IP to CORS Configuration**
   
   Edit `.fides/fides.toml`:
   ```toml
   cors_origins = [
     "http://localhost:3000", 
     "http://localhost:3001",
     "http://YOUR_IP_ADDRESS:3000",
     "http://YOUR_IP_ADDRESS:3001"
   ]
   ```

2. **Restart Fides API**
   ```bash
   sudo docker restart fides
   ```

3. **Verify CORS Configuration**
   ```bash
   curl -s -H "Origin: http://YOUR_IP:3001" -X GET http://YOUR_IP:8080/api/v1/health
   ```

#### Prevention
- Always add new IP addresses to CORS configuration before deployment
- Consider using IP ranges or wildcard patterns for dynamic environments

### 2. Cookie Domain Rejection

#### Symptoms
```
Cookie "fides_consent" has been rejected for invalid domain. 10.162.0.9:3001
```

#### Root Cause
Browsers reject cookies when explicit domains are set on IP addresses. The fides-js library was trying to set cookies with domain parameters on IP addresses.

#### Solution
1. **Verify fides-js Library Update**
   
   Check if the IP address cookie handling is in place:
   ```bash
   grep -n "isIPAddress" /home/myusername/WebstormProjects/fides/clients/fides-js/src/lib/cookie.ts
   ```

2. **Rebuild fides-js Library**
   ```bash
   sudo docker exec fides-fides-pc-1 sh -c "cd /fides/clients/fides-js && npm run build"
   ```

3. **Restart Privacy Center**
   ```bash
   sudo docker restart fides-fides-pc-1
   ```

#### Verification
- Open browser developer tools
- Check that no cookie domain rejection errors appear
- Verify `fides_consent` cookie is set in Application/Storage tab

### 3. API URL Not Dynamic

#### Symptoms
- Privacy Center still making requests to `http://0.0.0.0:8080` or `http://localhost:8080`
- API calls failing when accessed via IP address

#### Root Cause
- Environment variable `FIDES_PRIVACY_CENTER__FIDES_API_URL` is set, overriding dynamic parsing
- Dynamic host parsing not properly implemented

#### Solution
1. **Check Environment Variables**
   ```bash
   grep FIDES_PRIVACY_CENTER__FIDES_API_URL /home/myusername/WebstormProjects/fides/.env
   ```

2. **Remove or Comment Out Override**
   ```bash
   # Comment out or remove this line:
   # FIDES_PRIVACY_CENTER__FIDES_API_URL=http://localhost:8080/api/v1
   ```

3. **Verify Dynamic URL Construction**
   ```bash
   curl -s "http://YOUR_IP:3001/api/fides-js" | grep -o '"fidesApiUrl":"[^"]*"'
   ```

4. **Expected Output**
   ```
   "fidesApiUrl":"http://YOUR_IP:8080/api/v1"
   ```

### 4. Network Connectivity Issues

#### Symptoms
- Requests timeout or fail to connect
- API endpoints not reachable from browser

#### Root Cause
- Firewall blocking port 8080
- Docker networking issues
- Fides API not bound to correct interface

#### Solution
1. **Check Port Accessibility**
   ```bash
   curl -s -o /dev/null -w "%{http_code}" http://YOUR_IP:8080/health
   ```

2. **Verify Docker Port Binding**
   ```bash
   sudo docker ps | grep fides
   ```
   Look for `0.0.0.0:8080->8080/tcp`

3. **Check Firewall Rules**
   ```bash
   sudo ufw status
   # If needed, allow port 8080
   sudo ufw allow 8080
   ```

4. **Test Internal Connectivity**
   ```bash
   sudo docker exec fides-fides-pc-1 curl -s http://fides:8080/health
   ```

### 5. Privacy Center Build Issues

#### Symptoms
- Changes not taking effect
- Old configuration still being used
- Build errors in logs

#### Root Cause
- Privacy Center not rebuilding after changes
- Build cache issues
- TypeScript compilation errors

#### Solution
1. **Force Rebuild**
   ```bash
   sudo docker restart fides-fides-pc-1
   ```

2. **Check Build Logs**
   ```bash
   sudo docker logs fides-fides-pc-1 | tail -50
   ```

3. **Clear Build Cache**
   ```bash
   sudo docker exec fides-fides-pc-1 sh -c "rm -rf /fides/clients/privacy-center/.next"
   sudo docker restart fides-fides-pc-1
   ```

## Diagnostic Commands

### 1. Check Current Configuration

```bash
# Check API URL being served to client
curl -s "http://YOUR_IP:3001/api/fides-js" | jq '.fidesApiUrl'

# Check CORS configuration
grep cors_origins /home/myusername/WebstormProjects/fides/.fides/fides.toml

# Check environment variables
grep FIDES_PRIVACY_CENTER /home/myusername/WebstormProjects/fides/.env
```

### 2. Test API Connectivity

```bash
# Test Fides API health
curl -s http://YOUR_IP:8080/health

# Test CORS preflight
curl -s -H "Origin: http://YOUR_IP:3001" -H "Access-Control-Request-Method: GET" -X OPTIONS http://YOUR_IP:8080/api/v1/health

# Test actual API endpoint
curl -s -H "Origin: http://YOUR_IP:3001" -X GET http://YOUR_IP:8080/api/v1/id-verification/config
```

### 3. Verify Service Status

```bash
# Check running containers
sudo docker ps | grep fides

# Check container logs
sudo docker logs fides | tail -20
sudo docker logs fides-fides-pc-1 | tail -20

# Check container networking
sudo docker inspect fides | grep -A 10 "Networks"
```

## Browser Developer Tools Debugging

### 1. Console Tab
Look for these error patterns:
- `Cross-Origin Request Blocked`
- `TypeError: NetworkError when attempting to fetch resource`
- `Cookie has been rejected for invalid domain`

### 2. Network Tab
Check for:
- Failed requests (red status)
- Correct request URLs (should use your IP, not localhost)
- CORS headers in response

### 3. Application Tab
Verify:
- `fides_consent` cookie is set
- Cookie domain is correct (should be empty for IP addresses)

## Step-by-Step Troubleshooting Process

### Step 1: Verify Basic Connectivity
```bash
# Can you reach the Privacy Center?
curl -s -o /dev/null -w "%{http_code}" http://YOUR_IP:3001

# Can you reach the Fides API?
curl -s -o /dev/null -w "%{http_code}" http://YOUR_IP:8080/health
```

### Step 2: Check Dynamic URL Configuration
```bash
# Is the API URL dynamic?
curl -s "http://YOUR_IP:3001/api/fides-js" | grep fidesApiUrl
```

### Step 3: Verify CORS Configuration
```bash
# Is your IP in CORS origins?
grep -A 5 cors_origins /home/myusername/WebstormProjects/fides/.fides/fides.toml
```

### Step 4: Test Browser Requests
1. Open browser to `http://YOUR_IP:3001`
2. Open Developer Tools → Network tab
3. Try consent form submission
4. Check for failed requests

### Step 5: Check Cookie Behavior
1. Open Developer Tools → Application tab
2. Look for `fides_consent` cookie
3. Check console for cookie rejection errors

## Recovery Procedures

### Complete Reset
If all else fails, perform a complete reset:

```bash
# Stop all containers
sudo docker stop fides fides-fides-pc-1

# Remove containers (data will be preserved)
sudo docker rm fides fides-fides-pc-1

# Restart with docker-compose
cd /home/myusername/WebstormProjects/fides
sudo docker-compose up -d
```

### Configuration Rollback
To revert to localhost-only configuration:

1. **Remove IP addresses from CORS**
   ```toml
   cors_origins = [ "http://localhost:3000", "http://localhost:3001" ]
   ```

2. **Set explicit API URL**
   ```bash
   echo "FIDES_PRIVACY_CENTER__FIDES_API_URL=http://localhost:8080/api/v1" >> .env
   ```

3. **Restart services**
   ```bash
   sudo docker restart fides fides-fides-pc-1
   ```

## Getting Help

If issues persist after following this guide:

1. **Collect Diagnostic Information**
   - Browser console errors
   - Network tab failed requests
   - Docker container logs
   - Current configuration files

2. **Check Documentation**
   - Review implementation guides
   - Check for known issues

3. **Contact Support**
   - Provide diagnostic information
   - Include steps already attempted
   - Specify exact error messages
