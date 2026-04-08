module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-License-Key');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { curl_command, language, include_auth, include_headers } = req.body;

    if (!curl_command) {
      return res.status(400).json({ error: 'curl_command is required' });
    }

    const code = generateCode(
      curl_command,
      language || 'node',
      include_auth !== false,
      include_headers !== false
    );

    return res.status(200).json({
      code,
      language: language || 'node',
      original_command: curl_command
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};

/**
 * Parse cURL command and extract components
 */
function parseCurl(curlCommand) {
  const result = {
    url: '',
    method: 'GET',
    headers: {},
    body: null,
    auth: null
  };

  // Remove line breaks and normalize
  const cmd = curlCommand.replace(/\\\s*\n/g, ' ').trim();

  // Extract URL
  const urlMatch = cmd.match(/(?:^|\s)'([^']+)'|(?:^|\s)"([^"]+)"|https?:\/\/[^\s"']+/i);
  if (urlMatch) {
    result.url = urlMatch[1] || urlMatch[2] || urlMatch[0];
  }

  // Extract method
  const methodMatch = cmd.match(/-X\s+(\w+)/i);
  if (methodMatch) {
    result.method = methodMatch[1].toUpperCase();
  }

  // Extract headers
  const headerMatches = cmd.matchAll(/-H\s+(?:'([^']+)'|"([^"]+)")/gi);
  for (const match of headerMatches) {
    const header = match[1] || match[2];
    const colonIdx = header.indexOf(':');
    if (colonIdx > 0) {
      const key = header.substring(0, colonIdx).trim();
      const value = header.substring(colonIdx + 1).trim();
      result.headers[key] = value;

      // Check for auth headers
      if (key.toLowerCase() === 'authorization') {
        const lowerValue = value.toLowerCase();
        if (lowerValue.startsWith('bearer ')) {
          result.auth = { type: 'bearer', token: value.substring(7) };
        } else if (lowerValue.startsWith('basic ')) {
          result.auth = { type: 'basic', token: value.substring(6) };
        } else if (lowerValue.startsWith('apikey ')) {
          result.auth = { type: 'apikey', token: value.substring(7) };
        }
      }
    }
  }

  // Extract body
  const bodyMatch = cmd.match(/(?:-d|--data|--data-raw)\s+(?:'([^']*)'|"([^"]*)")/i);
  if (bodyMatch) {
    result.body = bodyMatch[1] || bodyMatch[2];
    if (!methodMatch) {
      result.method = 'POST';
    }
  }

  return result;
}

/**
 * Convert parsed curl to code in specified language
 */
function generateCode(curlCommand, language, includeAuth = true, includeHeaders = true) {
  const parsed = parseCurl(curlCommand);
  let code = '';

  switch (language.toLowerCase()) {
    case 'node':
    case 'javascript':
      code = generateNode(parsed, includeAuth, includeHeaders);
      break;
    case 'python':
      code = generatePython(parsed, includeAuth, includeHeaders);
      break;
    case 'go':
      code = generateGo(parsed, includeAuth, includeHeaders);
      break;
    case 'ruby':
      code = generateRuby(parsed, includeAuth, includeHeaders);
      break;
    case 'php':
      code = generatePHP(parsed, includeAuth, includeHeaders);
      break;
    case 'java':
      code = generateJava(parsed, includeAuth, includeHeaders);
      break;
    case 'csharp':
    case 'c#':
      code = generateCSharp(parsed, includeAuth, includeHeaders);
      break;
    default:
      code = '// Unsupported language: ' + language;
  }

  return code;
}

function generateNode(parsed, includeAuth, includeHeaders) {
  let code = `const axios = require('axios');

`;

  const options = [];
  options.push(`url: '${parsed.url}'`);
  options.push(`method: '${parsed.method}'`);

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    options.push(`headers: ${JSON.stringify(parsed.headers, null, 4).replace(/}/, '  }')}`);
  }

  if (parsed.body) {
    try {
      const bodyObj = JSON.parse(parsed.body);
      options.push(`data: ${JSON.stringify(bodyObj, null, 4).replace(/}/, '  }')}`);
    } catch {
      options.push(`data: \`${parsed.body}\``);
    }
  }

  code += `const response = await axios({\n  ${options.join(',\n  ')}\n});\n`;
  code += `\nconsole.log(response.data);`;

  return code;
}

function generatePython(parsed, includeAuth, includeHeaders) {
  let code = `import requests

`;

  const options = [];
  options.push(`url='${parsed.url}'`);
  options.push(`method='${parsed.method}'`);

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    options.push(`headers=${JSON.stringify(parsed.headers)}`);
  }

  if (parsed.body) {
    try {
      const bodyObj = JSON.parse(parsed.body);
      options.push(`json=${JSON.stringify(bodyObj)}`);
    } catch {
      options.push(`data='${parsed.body}'`);
    }
  }

  code += `response = requests.${parsed.method.toLowerCase()}(${options.join(', ')})\n`;
  code += `\nprint(response.json())`;

  return code;
}

function generateGo(parsed, includeAuth, includeHeaders) {
  let code = `package main

import (
	"bytes"
	"fmt"
	"net/http"
)

`;

  code += `func main() {\n`;
  code += `\tvar body *bytes.Reader\n`;
  if (parsed.body) {
    code += `\tbody = bytes.NewReader([]byte(\`${parsed.body}\`))\n`;
  } else {
    code += `\tbody = bytes.NewReader([]byte{})\n`;
  }

  code += `\treq, _ := http.NewRequest("${parsed.method}", "${parsed.url}", body)\n`;

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    for (const [key, value] of Object.entries(parsed.headers)) {
      code += `\treq.Header.Set("${key}", "${value}")\n`;
    }
  }

  code += `\tclient := &http.Client{}\n`;
  code += `\tresp, _ := client.Do(req)\n`;
  code += `\tdefer resp.Body.Close()\n`;
  code += `\n\tfmt.Println(resp.Status)\n}`;

  return code;
}

function generateRuby(parsed, includeAuth, includeHeaders) {
  let code = `require 'net/http'
require 'json'

`;

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    code += `headers = {\n`;
    for (const [key, value] of Object.entries(parsed.headers)) {
      code += `\t'${key}' => '${value}',\n`;
    }
    code += `}\n\n`;
  }

  code += `uri = URI('${parsed.url}')\n`;
  code += `http = Net::HTTP.new(uri.host, uri.port)\n`;
  code += `http.use_ssl = true\n\n`;

  const requestType = parsed.method === 'POST' ? 'Post' : 'Get';
  code += `request = Net::HTTP::${requestType}.new(uri)\n`;

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    code += `headers.each { |key, value| request[key] = value }\n`;
  }

  if (parsed.body) {
    code += `request.body = '${parsed.body.replace(/'/g, "\\'")}'\n`;
  }

  code += `\nresponse = http.request(request)\nputs response.read_body`;

  return code;
}

function generatePHP(parsed, includeAuth, includeHeaders) {
  let code = `<?php

$ch = curl_init();

`;

  code += `curl_setopt($ch, CURLOPT_URL, "${parsed.url}");\n`;
  code += `curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n`;

  if (parsed.method === 'POST') {
    code += `curl_setopt($ch, CURLOPT_POST, true);\n`;
  }

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    code += `curl_setopt($ch, CURLOPT_HTTPHEADER, [\n`;
    for (const [key, value] of Object.entries(parsed.headers)) {
      code += `\t'${key}: ${value}',\n`;
    }
    code += `]);\n`;
  }

  if (parsed.body) {
    code += `curl_setopt($ch, CURLOPT_POSTFIELDS, '${parsed.body.replace(/'/g, "\\'")}');\n`;
  }

  code += `\n$response = curl_exec($ch);\ncurl_close($ch);\n\necho $response;\n?>`;

  return code;
}

function generateJava(parsed, includeAuth, includeHeaders) {
  let code = `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class Main {
    public static void main(String[] args) throws Exception {
        HttpClient client = HttpClient.newHttpClient();

`;

  let headers = '';
  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    headers += '\n';
    for (const [key, value] of Object.entries(parsed.headers)) {
      headers += `            .header("${key}", "${value}")\n`;
    }
  }

  let bodyMethod = '.DELETE';
  if (parsed.method === 'POST') bodyMethod = '.POST';
  else if (parsed.method === 'PUT') bodyMethod = '.PUT';
  else if (parsed.method === 'PATCH') bodyMethod = '.PATCH';

  code += `        HttpRequest request = HttpRequest.newBuilder()\n`;
  code += `            .uri(URI.create("${parsed.url}"))\n`;

  if (parsed.body) {
    code += `            ${bodyMethod}(HttpRequest.BodyPublishers.ofString("${parsed.body.replace(/"/g, '\\"')}"))\n`;
  } else {
    code += `            .GET()\n`;
  }

  code += `            ${headers ? headers.trim() : '            .GET()'}\n`;
  code += `            .build();\n\n`;

  code += `        HttpResponse<String> response = client.send(request,\n            HttpResponse.BodyHandlers.ofString());\n\n`;
  code += `        System.out.println(response.body());\n`;
  code += `    }\n}`;

  return code;
}

function generateCSharp(parsed, includeAuth, includeHeaders) {
  let code = `using System;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;

class Program
{
    static async Task Main()
    {
        using var client = new HttpClient();

`;

  if (includeHeaders && Object.keys(parsed.headers).length > 0) {
    for (const [key, value] of Object.entries(parsed.headers)) {
      code += `        client.DefaultRequestHeaders.Add("${key}", "${value}");\n`;
    }
  }

  code += `\n`;

  let bodyContent = '';
  if (parsed.body) {
    bodyContent = `, new StringContent("${parsed.body.replace(/"/g, '\\"')}", Encoding.UTF8, "application/json")`;
  }

  const method = parsed.method === 'GET' ? 'GetAsync' :
                 parsed.method === 'POST' ? 'PostAsync' :
                 parsed.method === 'PUT' ? 'PutAsync' : 'SendAsync';

  code += `        var response = await client.${method}("${parsed.url}"${bodyContent});\n`;
  code += `\n`;
  code += `        var content = await response.Content.ReadAsStringAsync();\n`;
  code += `        Console.WriteLine(content);\n`;
  code += `    }\n}`;

  return code;
}