# Privacy Center IP Address Support

This document describes the implementation of IP address support for the Fides Privacy Center, including dynamic host parsing and cookie domain handling.

## Overview

The Fides Privacy Center has been enhanced to support access via IP addresses (both internal and external) in addition to traditional domain names. This includes:

1. **Dynamic Host Parsing** - Automatically detects the host used to access the Privacy Center and constructs API URLs accordingly
2. **CORS Configuration** - Configures the Fides API to accept requests from IP addresses
3. **Cookie Domain Handling** - Properly handles consent cookies when using IP addresses

## Problem Statement

### Original Issues

1. **Hardcoded localhost URLs** - The Privacy Center was configured with hardcoded `localhost` URLs that didn't work when accessed via IP addresses
2. **CORS blocking** - Browser requests from IP addresses were blocked due to missing CORS configuration
3. **Cookie domain rejection** - Browsers rejected consent cookies when explicit domains were set on IP addresses

### Error Examples

```
Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://fides:8080/api/v1/consent-request
```

```
Cookie "fides_consent" has been rejected for invalid domain. 10.162.0.9:3001
```

## Solution Architecture

### 1. Dynamic Host Parsing

The Privacy Center now dynamically extracts the hostname from incoming requests and constructs API URLs using the same host.

#### Implementation Details

**File: `clients/privacy-center/app/server-environment.ts`**
```typescript
export const getClientSettings = (requestHost?: string): PrivacyCenterClientSettings => {
  const settings = loadEnvironmentVariables();

  // Dynamically construct FIDES_API_URL based on request host if available
  let fidesApiUrl = settings.FIDES_API_URL;
  if (requestHost && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL) {
    const hostname = requestHost.split(':')[0]; // Extract hostname without port
    fidesApiUrl = `http://${hostname}:8080/api/v1`;
  }

  const clientSettings: PrivacyCenterClientSettings = {
    FIDES_API_URL: fidesApiUrl,
    // ... other settings
  };
  return clientSettings;
};
```

**File: `clients/privacy-center/pages/api/fides-js.ts`**
```typescript
// Dynamically construct FIDES_API_URL based on request host
const requestHost = req.headers.host;
const hostname = requestHost ? requestHost.split(':')[0] : null;
const dynamicFidesApiUrl = hostname && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL
  ? `http://${hostname}:8080/api/v1`
  : environment.settings.FIDES_API_URL;

// Use dynamic URL in configuration
fidesApiUrl: dynamicFidesApiUrl,
```

#### Server-Side Rendering Integration

**Files Modified:**
- `clients/privacy-center/app/(index)/page.tsx`
- `clients/privacy-center/app/[propertyPath]/page.tsx`
- `clients/privacy-center/app/external-tasks/page.tsx`

```typescript
import { headers } from "next/headers";

const Home = async ({ searchParams }: { searchParams: NextSearchParams }) => {
  // Get request host for dynamic API URL construction
  const headersList = await headers();
  const requestHost = headersList.get("host");

  const serverEnvironment = await getPrivacyCenterEnvironmentCached({
    searchParams,
    requestHost: requestHost || undefined,
  });
  // ...
};
```

### 2. CORS Configuration

The Fides API CORS configuration has been updated to accept requests from IP addresses.

**File: `.fides/fides.toml`**
```toml
cors_origins = [
  "http://localhost:3000", 
  "http://localhost:3001", 
  "http://0.0.0.0:3000", 
  "http://0.0.0.0:3001", 
  "http://127.0.0.1:3000", 
  "http://127.0.0.1:3001", 
  "http://10.162.0.9:3000", 
  "http://10.162.0.9:3001", 
  "http://35.234.252.18:3000", 
  "http://35.234.252.18:3001"
]
```

### 3. Cookie Domain Handling

The fides-js library has been enhanced to properly handle cookies when using IP addresses.

**File: `clients/fides-js/src/lib/cookie.ts`**
```typescript
export const saveFidesCookie = (
  cookie: FidesCookie,
  base64Cookie: boolean = false,
) => {
  // ... existing code ...

  const hostname = window.location.hostname;
  
  // Check if hostname is an IP address (IPv4 pattern)
  const isIPAddress = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
  
  if (isIPAddress) {
    // For IP addresses, don't set explicit domain - let browser use current hostname
    const c = cookies.set(CONSENT_COOKIE_NAME, encodedCookie, {
      path: "/",
      expires: CONSENT_COOKIE_MAX_AGE_DAYS,
    });
    // ... handle success ...
  } else {
    // For domain names, use the existing logic to find top viable domain
    const hostnameParts = hostname.split(".");
    // ... existing domain logic ...
  }
};
```

## Configuration

### Environment Variables

The dynamic host parsing respects existing environment variable configuration:

- `FIDES_PRIVACY_CENTER__FIDES_API_URL` - If set, this URL will be used instead of dynamic parsing
- If not set, the system will automatically construct the API URL based on the request host

### Adding New IP Addresses

To support additional IP addresses, update the CORS configuration in `.fides/fides.toml`:

```toml
cors_origins = [
  # ... existing origins ...
  "http://YOUR_NEW_IP:3000",
  "http://YOUR_NEW_IP:3001"
]
```

Then restart the Fides API:
```bash
sudo docker restart fides
```

## Testing

### Test Scenarios

1. **Localhost Access**
   - URL: `http://localhost:3001`
   - Expected API URL: `http://localhost:8080/api/v1`

2. **Internal IP Access**
   - URL: `http://10.162.0.9:3001`
   - Expected API URL: `http://10.162.0.9:8080/api/v1`

3. **External IP Access**
   - URL: `http://35.234.252.18:3001`
   - Expected API URL: `http://35.234.252.18:8080/api/v1`

### Verification Steps

1. **Check API URL Configuration**
   ```bash
   curl -s "http://YOUR_IP:3001/api/fides-js" | grep -o '"fidesApiUrl":"[^"]*"'
   ```

2. **Test CORS Configuration**
   ```bash
   curl -s -H "Origin: http://YOUR_IP:3001" -X GET http://YOUR_IP:8080/api/v1/id-verification/config
   ```

3. **Verify Cookie Behavior**
   - Open browser developer tools
   - Check for cookie domain rejection errors
   - Verify `fides_consent` cookie is set successfully

## Troubleshooting

### Common Issues

1. **CORS Errors**
   - **Symptom**: `Cross-Origin Request Blocked` errors in browser console
   - **Solution**: Add the IP address to `cors_origins` in `.fides/fides.toml` and restart Fides API

2. **Cookie Domain Errors**
   - **Symptom**: `Cookie has been rejected for invalid domain` errors
   - **Solution**: Rebuild fides-js library with IP address cookie handling

3. **API URL Not Dynamic**
   - **Symptom**: Still using hardcoded URLs instead of dynamic host
   - **Solution**: Ensure `FIDES_PRIVACY_CENTER__FIDES_API_URL` is not set, restart Privacy Center

### Build Commands

**Rebuild fides-js library:**
```bash
sudo docker exec fides-fides-pc-1 sh -c "cd /fides/clients/fides-js && npm run build"
```

**Restart services:**
```bash
sudo docker restart fides fides-fides-pc-1
```

## Benefits

1. **Network Flexibility** - Works with any hostname or IP address
2. **No Hardcoded Dependencies** - Automatically adapts to deployment environment
3. **Improved Accessibility** - Supports both internal and external network access
4. **Consistent User Experience** - Same functionality regardless of access method

## Future Considerations

1. **IPv6 Support** - Current IP detection only supports IPv4 addresses
2. **HTTPS Support** - May need additional configuration for SSL certificates on IP addresses
3. **Wildcard CORS** - Consider wildcard CORS patterns for dynamic IP ranges
4. **Cookie Security** - Additional security considerations for IP-based deployments
