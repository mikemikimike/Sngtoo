# MCP Server

While the app is open, Sngtoo serves a local MCP endpoint at `http://127.0.0.1:17861/mcp`:

```json
{
  "mcpServers": {
    "sngtoo": {
      "url": "http://127.0.0.1:17861/mcp"
    }
  }
}
```

Available tools:

- `list_models`
- `generate_image`
- `refine_image`
- `list_gallery`
- `get_engine_status`
