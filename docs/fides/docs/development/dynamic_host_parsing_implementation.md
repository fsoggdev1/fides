# Dynamic Host Parsing Implementation Guide

This document provides a detailed technical guide for the dynamic host parsing implementation in the Fides Privacy Center.

## Architecture Overview

The dynamic host parsing system consists of three main components:

1. **Server-Side Host Detection** - Extracts host information from incoming HTTP requests
2. **Dynamic URL Construction** - Builds API URLs using the detected host
3. **Client-Side Configuration** - Passes dynamic URLs to the browser-side JavaScript

## Implementation Flow

```mermaid
graph TD
    A[Browser Request] --> B[Next.js Server]
    B --> C[Extract Host Header]
    C --> D[Parse Hostname]
    D --> E[Construct API URL]
    E --> F[Pass to Client Settings]
    F --> G[Load into Redux Store]
    G --> H[Browser API Calls]
```

## Code Implementation

### 1. Host Detection and URL Construction

**Location**: `clients/privacy-center/app/server-environment.ts`

```typescript
/**
 * Returns the env variables that should be shared with the client
 * @param requestHost - Optional host from the incoming request
 */
export const getClientSettings = (requestHost?: string): PrivacyCenterClientSettings => {
  const settings = loadEnvironmentVariables();

  // Dynamically construct FIDES_API_URL based on request host if available
  let fidesApiUrl = settings.FIDES_API_URL;
  if (requestHost && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL) {
    // Only use dynamic host if no explicit FIDES_API_URL is set via environment variable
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

### 2. Server-Side Rendering Integration

**Location**: `clients/privacy-center/app/(index)/page.tsx`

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

  // ... rest of component
};
```

### 3. API Endpoint Dynamic URL Override

**Location**: `clients/privacy-center/pages/api/fides-js.ts`

```typescript
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // ... existing code ...

  // Dynamically construct FIDES_API_URL based on request host
  const requestHost = req.headers.host;
  const hostname = requestHost ? requestHost.split(':')[0] : null;
  const dynamicFidesApiUrl = hostname && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL
    ? `http://${hostname}:8080/api/v1`
    : environment.settings.FIDES_API_URL;

  // ... configuration object ...
  const config = {
    // ... other config ...
    fidesApiUrl: dynamicFidesApiUrl,
  };

  // ... rest of handler
}
```

### 4. Environment Function Parameter Update

**Location**: `clients/privacy-center/app/server-utils/getPrivacyCenterEnvironment.ts`

```typescript
const getPrivacyCenterEnvironment = async ({
  propertyPath,
  searchParams,
  skipGeolocation,
  requestHost, // New parameter
}: {
  propertyPath?: string;
  searchParams?: NextSearchParams;
  skipGeolocation?: boolean;
  requestHost?: string; // New parameter type
} = {}): Promise<PrivacyCenterEnvironment> => {
  // ... existing code ...

  // Get client settings from env variables, passing request host for dynamic API URL
  const settings = getClientSettings(requestHost);

  // ... rest of function
};
```

## Host Parsing Logic

### Hostname Extraction

The system extracts the hostname from the `Host` header and removes the port number:

```typescript
const hostname = requestHost ? requestHost.split(':')[0] : null;
```

**Examples:**
- `localhost:3001` → `localhost`
- `10.162.0.9:3001` → `10.162.0.9`
- `35.234.252.18:3001` → `35.234.252.18`
- `example.com:3001` → `example.com`

### API URL Construction

The API URL is constructed by combining the extracted hostname with the standard Fides API port and path:

```typescript
const apiUrl = `http://${hostname}:8080/api/v1`;
```

**Examples:**
- `localhost` → `http://localhost:8080/api/v1`
- `10.162.0.9` → `http://10.162.0.9:8080/api/v1`
- `35.234.252.18` → `http://35.234.252.18:8080/api/v1`

## Configuration Priority

The system respects configuration priority in the following order:

1. **Explicit Environment Variable** - `FIDES_PRIVACY_CENTER__FIDES_API_URL`
2. **Dynamic Host Parsing** - Constructed from request host
3. **Default Fallback** - `http://0.0.0.0:8080/api/v1`

```typescript
let fidesApiUrl = settings.FIDES_API_URL; // Default fallback

if (requestHost && !process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL) {
  // Only use dynamic parsing if no explicit URL is set
  const hostname = requestHost.split(':')[0];
  fidesApiUrl = `http://${hostname}:8080/api/v1`;
}
```

## Integration Points

### 1. Server-Side Rendering (SSR)

All main page components have been updated to pass request host information:

- `app/(index)/page.tsx` - Main homepage
- `app/[propertyPath]/page.tsx` - Property-specific pages
- `app/external-tasks/page.tsx` - External tasks page

### 2. API Endpoints

The `/api/fides-js` endpoint has been enhanced to provide dynamic API URLs for client-side JavaScript configuration.

### 3. Redux Store Integration

The dynamic API URL is loaded into the Redux store through the existing `LoadServerEnvironmentIntoStores` component, ensuring client-side API calls use the correct URL.

## Error Handling

### Missing Host Header

If the host header is missing, the system falls back to the default configuration:

```typescript
const requestHost = headersList.get("host");
// If requestHost is null, getClientSettings will use default URL
const settings = getClientSettings(requestHost || undefined);
```

### Invalid Host Format

The hostname extraction is defensive against malformed host headers:

```typescript
const hostname = requestHost ? requestHost.split(':')[0] : null;
// If split fails or returns empty, hostname will be null and default URL is used
```

## Testing and Validation

### Unit Test Scenarios

1. **Valid Host Headers**
   ```typescript
   expect(getClientSettings("localhost:3001")).toHaveProperty("FIDES_API_URL", "http://localhost:8080/api/v1");
   expect(getClientSettings("10.162.0.9:3001")).toHaveProperty("FIDES_API_URL", "http://10.162.0.9:8080/api/v1");
   ```

2. **Environment Variable Override**
   ```typescript
   process.env.FIDES_PRIVACY_CENTER__FIDES_API_URL = "http://custom.api:8080/api/v1";
   expect(getClientSettings("localhost:3001")).toHaveProperty("FIDES_API_URL", "http://custom.api:8080/api/v1");
   ```

3. **Missing Host Header**
   ```typescript
   expect(getClientSettings()).toHaveProperty("FIDES_API_URL", "http://0.0.0.0:8080/api/v1");
   ```

### Integration Testing

1. **API URL Verification**
   ```bash
   curl -s "http://YOUR_HOST:3001/api/fides-js" | jq '.fidesApiUrl'
   ```

2. **CORS Validation**
   ```bash
   curl -H "Origin: http://YOUR_HOST:3001" http://YOUR_HOST:8080/api/v1/health
   ```

## Performance Considerations

### Caching

The `getPrivacyCenterEnvironmentCached` function uses React's `cache()` to avoid redundant processing, but the dynamic host parsing adds minimal overhead as it only involves string manipulation.

### Memory Usage

The dynamic URL construction creates new string objects but has negligible memory impact as it's only executed during request processing.

## Security Considerations

### Host Header Injection

The system is vulnerable to Host header injection attacks. Consider implementing host validation:

```typescript
const allowedHosts = ['localhost', '10.162.0.9', '35.234.252.18'];
const hostname = requestHost ? requestHost.split(':')[0] : null;

if (hostname && !allowedHosts.includes(hostname)) {
  // Use default URL or reject request
  fidesApiUrl = settings.FIDES_API_URL;
}
```

### CORS Security

Each new host must be explicitly added to the CORS configuration, preventing unauthorized cross-origin requests.

## Deployment Considerations

### Docker Networking

The implementation assumes the Fides API is accessible on port 8080 from the same host. Ensure Docker networking allows this connectivity.

### Load Balancers

When deployed behind load balancers, ensure the original host header is preserved or use `X-Forwarded-Host` headers.

### HTTPS Support

For HTTPS deployments, update the URL construction to use `https://`:

```typescript
const protocol = req.headers['x-forwarded-proto'] || 'http';
fidesApiUrl = `${protocol}://${hostname}:8080/api/v1`;
```
