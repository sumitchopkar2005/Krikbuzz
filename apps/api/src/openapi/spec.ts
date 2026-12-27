/**
 * OpenAPI 3.0 description of the Krikbuzz Live API.
 * Served at GET /api/openapi.json and rendered at GET /api/docs.
 */

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: unknown) => ({ 'application/json': { schema } });

const errorResponse = {
  description: 'Error response',
  content: json({
    type: 'object',
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string' },
          details: {},
          requestId: { type: 'string' },
        },
      },
    },
  }),
};

const bearerAuth = [{ bearerAuth: [] }];
const ok = (description: string, schema: unknown) => ({ description, content: json(schema) });

const teamSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    slug: { type: 'string' },
    name: { type: 'string' },
    shortName: { type: 'string' },
    primaryColor: { type: 'string' },
    secondaryColor: { type: 'string' },
    logo: { type: 'string' },
    description: { type: 'string' },
    homeVenue: { type: 'string', nullable: true },
    isSynthetic: { type: 'boolean' },
  },
};

const ballSchema = {
  type: 'object',
  required: ['id', 'matchId', 'cycleId', 'seq', 'innings', 'over', 'ballInOver', 'legalBall', 'score'],
  properties: {
    id: { type: 'string' },
    matchId: { type: 'string', example: 'demo' },
    cycleId: { type: 'string' },
    seq: { type: 'integer', example: 42 },
    innings: { type: 'integer', enum: [1, 2] },
    over: { type: 'integer', description: '1-based over number in progress when bowled', example: 6 },
    ballInOver: { type: 'integer', description: '1-based slot in the over', example: 3 },
    legalBall: { type: 'boolean' },
    batterId: { type: 'string' },
    nonStrikerId: { type: 'string' },
    bowlerId: { type: 'string' },
    batRuns: { type: 'integer' },
    extraRuns: { type: 'integer' },
    extraType: { type: 'string', nullable: true, enum: ['WIDE', 'NO_BALL', 'BYE', 'LEG_BYE', null] },
    totalRuns: { type: 'integer' },
    eventType: {
      type: 'string',
      enum: ['DOT', 'SINGLE', 'TWO', 'THREE', 'FOUR', 'SIX', 'WICKET', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE'],
    },
    isWicket: { type: 'boolean' },
    dismissalType: { type: 'string', nullable: true, enum: ['BOWLED', 'CAUGHT', 'LBW', 'STUMPED', 'RUN_OUT', null] },
    dismissedPlayerId: { type: 'string', nullable: true },
    isFreeHit: { type: 'boolean' },
    score: {
      type: 'object',
      properties: {
        runs: { type: 'integer', example: 46 },
        wickets: { type: 'integer', example: 1 },
        overs: { type: 'string', example: '5.3' },
      },
    },
    timestamp: { type: 'string', format: 'date-time' },
  },
};

const authResponse = {
  type: 'object',
  required: ['token', 'user'],
  properties: {
    token: { type: 'string', description: 'Short-lived JWT access token (send as Bearer token)' },
    refreshToken: { type: 'string', description: 'Opaque refresh token (also set as httpOnly cookie)' },
    expiresIn: { type: 'integer', example: 900 },
    user: {
      type: 'object',
      required: ['id', 'email', 'name', 'role'],
      properties: {
        id: { type: 'string' },
        email: { type: 'string', format: 'email' },
        name: { type: 'string' },
        role: { type: 'string', enum: ['fan', 'admin'] },
      },
    },
  },
};

const supplementalPaths = {
  "/api/ai/status": {
    "get": {
      "summary": "GET /api/ai/status",
      "tags": [
        "ai"
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/openapi.json": {
    "get": {
      "summary": "GET /api/openapi.json",
      "tags": [
        "openapi.json"
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/ws/metrics": {
    "get": {
      "summary": "GET /api/admin/ws/metrics",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/analytics": {
    "get": {
      "summary": "GET /api/admin/analytics",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/chat/reports": {
    "get": {
      "summary": "GET /api/admin/chat/reports",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/ai/metrics": {
    "get": {
      "summary": "GET /api/admin/ai/metrics",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/operations": {
    "get": {
      "summary": "GET /api/admin/operations",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/jobs/{queue}/{job}/retry": {
    "post": {
      "summary": "POST /api/admin/jobs/{queue}/{job}/retry",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "queue",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "job",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/matches": {
    "post": {
      "summary": "POST /api/admin/matches",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "title": {
                  "type": "string"
                },
                "venue": {
                  "type": "string"
                },
                "homeTeamId": {
                  "type": "string"
                },
                "awayTeamId": {
                  "type": "string"
                },
                "scheduledStart": {
                  "type": "string",
                  "format": "date-time"
                }
              },
              "required": [
                "title",
                "venue",
                "homeTeamId",
                "awayTeamId",
                "scheduledStart"
              ]
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/admin/matches/{id}": {
    "patch": {
      "summary": "PATCH /api/admin/matches/{id}",
      "tags": [
        "Admin"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "oneOf": [
                {
                  "type": "object",
                  "properties": {
                    "title": {
                      "type": "string"
                    },
                    "venue": {
                      "type": "string"
                    },
                    "homeTeamId": {
                      "type": "string"
                    },
                    "awayTeamId": {
                      "type": "string"
                    },
                    "scheduledStart": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "title",
                    "venue",
                    "homeTeamId",
                    "awayTeamId",
                    "scheduledStart"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "status": {
                      "type": "string",
                      "enum": [
                        "ABANDONED"
                      ]
                    }
                  },
                  "required": [
                    "status"
                  ]
                }
              ]
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/win-probability": {
    "get": {
      "summary": "GET /api/matches/{id}/win-probability",
      "tags": [
        "matches"
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "cycleId",
          "in": "query",
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/summary": {
    "get": {
      "summary": "GET /api/matches/{id}/summary",
      "tags": [
        "matches"
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "cycleId",
          "in": "query",
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/ask": {
    "post": {
      "summary": "POST /api/matches/{id}/ask",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "question": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 500
                }
              },
              "required": [
                "question"
              ]
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "answer": {
                    "type": "string"
                  }
                },
                "required": [
                  "answer"
                ]
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat": {
    "post": {
      "summary": "POST /api/matches/{id}/chat",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "text": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 500
                }
              },
              "required": [
                "text"
              ]
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    },
    "get": {
      "summary": "GET /api/matches/{id}/chat",
      "tags": [
        "matches"
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "limit",
          "in": "query",
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/{messageId}/report": {
    "post": {
      "summary": "POST /api/matches/{id}/chat/{messageId}/report",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "messageId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "reason": {
                  "type": "string"
                }
              }
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/{messageId}": {
    "delete": {
      "summary": "DELETE /api/matches/{id}/chat/{messageId}",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "messageId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/users/{userId}/mute": {
    "post": {
      "summary": "POST /api/matches/{id}/chat/users/{userId}/mute",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "userId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "minutes": {
                  "type": "integer",
                  "minimum": 1
                },
                "reason": {
                  "type": "string"
                }
              }
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/users/{userId}/suspend": {
    "post": {
      "summary": "POST /api/matches/{id}/chat/users/{userId}/suspend",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "userId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "minutes": {
                  "type": "integer",
                  "minimum": 1
                },
                "reason": {
                  "type": "string"
                }
              }
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/users/{userId}/unmute": {
    "post": {
      "summary": "POST /api/matches/{id}/chat/users/{userId}/unmute",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "userId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/chat/users/{userId}/unsuspend": {
    "post": {
      "summary": "POST /api/matches/{id}/chat/users/{userId}/unsuspend",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "userId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/predictions": {
    "post": {
      "summary": "POST /api/matches/{id}/predictions",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "innings": {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 2
                },
                "over": {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 50
                },
                "bucket": {
                  "type": "string",
                  "enum": [
                    "0-5",
                    "6-10",
                    "11+"
                  ]
                },
                "cycleId": {
                  "type": "string"
                }
              },
              "required": [
                "innings",
                "over",
                "bucket"
              ]
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/leaderboard": {
    "get": {
      "summary": "GET /api/matches/{id}/leaderboard",
      "tags": [
        "matches"
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        },
        {
          "name": "cycleId",
          "in": "query",
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "entries": {
                    "type": "array",
                    "items": {
                      "type": "object"
                    }
                  }
                },
                "required": [
                  "entries"
                ]
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/matches/{id}/predictions/me": {
    "get": {
      "summary": "GET /api/matches/{id}/predictions/me",
      "tags": [
        "matches"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/push/vapid-public-key": {
    "get": {
      "summary": "GET /api/push/vapid-public-key",
      "tags": [
        "push"
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/push/subscribe": {
    "post": {
      "summary": "POST /api/push/subscribe",
      "tags": [
        "push"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "endpoint": {
                  "type": "string",
                  "format": "uri"
                },
                "p256dh": {
                  "type": "string"
                },
                "auth": {
                  "type": "string"
                }
              },
              "required": [
                "endpoint",
                "p256dh",
                "auth"
              ]
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/push/unsubscribe": {
    "post": {
      "summary": "POST /api/push/unsubscribe",
      "tags": [
        "push"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "endpoint": {
                  "type": "string"
                }
              },
              "required": [
                "endpoint"
              ]
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  },
  "/api/notifications/preferences": {
    "get": {
      "summary": "GET /api/notifications/preferences",
      "tags": [
        "notifications"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    },
    "patch": {
      "summary": "PATCH /api/notifications/preferences",
      "tags": [
        "notifications"
      ],
      "security": [
        {
          "bearerAuth": []
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "type": "object",
              "properties": {
                "wickets": {
                  "type": "boolean"
                },
                "inningsEnd": {
                  "type": "boolean"
                },
                "matchResult": {
                  "type": "boolean"
                }
              }
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Success",
          "content": {
            "application/json": {
              "schema": {
                "type": "object"
              }
            }
          }
        },
        "default": {
          "description": "Request rejected or service unavailable"
        }
      }
    }
  }
};

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Krikbuzz Live API',
    version: '1.1.0',
    description:
      'API for Krikbuzz Live: authentication, teams and players, matches, sequenced ball replay, scorecards, AI commentary and fallback, statistics and admin operations. All match data is synthetic and produced by the built-in cricket engine.',
  },
  servers: [{ url: '/', description: 'Current host' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Users' },
    { name: 'Matches' },
    { name: 'Scorecard & Statistics' },
    { name: 'Teams' },
    { name: 'Players' },
    { name: 'Admin' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {},
              requestId: { type: 'string' },
            },
          },
        },
      },
      Team: teamSchema,
      Ball: ballSchema,
      AuthResponse: authResponse,
      MatchListItem: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'demo' },
          title: { type: 'string' },
          format: { type: 'string', example: 'T20' },
          oversPerInnings: { type: 'integer', example: 20 },
          venue: { type: 'string' },
          status: { type: 'string', enum: ['upcoming', 'live', 'innings_break', 'completed', 'abandoned'] },
          scheduledStart: { type: 'string', format: 'date-time' },
          isSimulated: { type: 'boolean' },
          isFeatured: { type: 'boolean' },
          homeTeam: ref('Team'),
          awayTeam: ref('Team'),
          currentCycle: {
            type: 'object',
            nullable: true,
            properties: { id: { type: 'string' }, cycleNumber: { type: 'integer' }, status: { type: 'string' } },
          },
          currentInningsNumber: { type: 'integer', nullable: true },
          target: { type: 'integer', nullable: true },
          resultSummary: { type: 'string', nullable: true },
          winnerTeamId: { type: 'string', nullable: true },
          innings: { type: 'array', items: { type: 'object' } },
          live: {
            type: 'object',
            nullable: true,
            properties: {
              battingTeamId: { type: 'string' },
              bowlingTeamId: { type: 'string' },
              score: {
                type: 'object',
                properties: { runs: { type: 'integer' }, wickets: { type: 'integer' }, overs: { type: 'string' } },
              },
              lastSeq: { type: 'integer' },
              lastBallAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
        },
      },
      Scorecard: {
        type: 'object',
        properties: {
          matchId: { type: 'string' },
          cycleId: { type: 'string', nullable: true },
          cycleNumber: { type: 'integer', nullable: true },
          matchStatus: { type: 'string' },
          innings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                number: { type: 'integer' },
                totalRuns: { type: 'integer' },
                wickets: { type: 'integer' },
                legalBalls: { type: 'integer' },
                overs: { type: 'string' },
                runRate: { type: 'number' },
                extras: { type: 'object' },
                batting: { type: 'array', items: { type: 'object' } },
                yetToBat: { type: 'array', items: { type: 'object' } },
                bowling: { type: 'array', items: { type: 'object' } },
                fallOfWickets: { type: 'array', items: { type: 'object' } },
                partnerships: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
      },
      ScorecardBatter: {
        type: 'object',
        properties: {
          playerId: { type: 'string' },
          name: { type: 'string' },
          runs: { type: 'integer' },
          balls: { type: 'integer' },
          fours: { type: 'integer' },
          sixes: { type: 'integer' },
          strikeRate: { type: 'number' },
          status: { type: 'string', enum: ['YET_TO_BAT', 'NOT_OUT', 'OUT'] },
          isStriker: { type: 'boolean' },
          isNonStriker: { type: 'boolean' },
          dismissal: { type: 'object', nullable: true },
        },
      },
      ScorecardBowler: {
        type: 'object',
        properties: {
          playerId: { type: 'string' },
          name: { type: 'string' },
          legalBalls: { type: 'integer' },
          overs: { type: 'string' },
          maidens: { type: 'integer' },
          runsConceded: { type: 'integer' },
          wickets: { type: 'integer' },
          economy: { type: 'number' },
          wides: { type: 'integer' },
          noBalls: { type: 'integer' },
        },
      },
    },
  },
  paths: {
    ...supplementalPaths,
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness check',
        responses: {
          200: ok('Service is alive', {
            type: 'object',
            required: ['status'],
            properties: { status: { type: 'string', example: 'ok' } },
          }),
        },
      },
    },
    '/api/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness check (database + Redis)',
        responses: { 200: { description: 'Ready' }, 503: { description: 'Not ready' } },
      },
    },
    '/api/auth/signup': {
      post: {
        tags: ['Auth'],
        summary: 'Create a fan account (role is always fan)',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['email', 'password', 'name'],
            additionalProperties: false,
            properties: {
              email: { type: 'string', format: 'email', example: 'fan@example.com' },
              password: { type: 'string', example: 'SecurePassword123!' },
              name: { type: 'string', example: 'Cricket Fan' },
            },
          }),
        },
        responses: {
          201: ok('Account created', ref('AuthResponse')),
          409: { ...errorResponse, description: 'Email already registered' },
          422: { ...errorResponse, description: 'Validation error' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['email', 'password'],
            additionalProperties: false,
            properties: {
              email: { type: 'string', format: 'email', example: 'fan@example.com' },
              password: { type: 'string', example: 'SecurePassword123!' },
            },
          }),
        },
        responses: {
          200: ok('Signed in', ref('AuthResponse')),
          401: { ...errorResponse, description: 'Invalid credentials' },
          422: { ...errorResponse, description: 'Validation error' },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate the refresh token (cookie or body) and get a new access token',
        requestBody: {
          required: false,
          content: json({
            type: 'object',
            properties: { refreshToken: { type: 'string' } },
          }),
        },
        responses: {
          200: ok('New token pair', ref('AuthResponse')),
          401: { ...errorResponse, description: 'Invalid, expired, revoked or reused refresh token' },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke the refresh session and clear the cookie',
        responses: { 200: ok('Logged out', { type: 'object', properties: { success: { type: 'boolean' } } }) },
      },
    },
    '/api/auth/change-password': {
      post: {
        tags: ['Auth'],
        security: bearerAuth,
        summary: 'Change password. Revokes all sessions and issues a fresh token pair.',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['currentPassword', 'newPassword'],
            properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string' } },
          }),
        },
        responses: {
          200: ok('Password changed', authResponse),
          400: { ...errorResponse, description: 'Current password incorrect' },
          401: { ...errorResponse, description: 'Unauthenticated' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        security: bearerAuth,
        summary: 'Current user profile and preferences',
        responses: {
          200: ok('Current user', { type: 'object', properties: { user: { type: 'object' } } }),
          401: errorResponse,
        },
      },
    },
    '/api/users/me': {
      patch: {
        tags: ['Users'],
        security: bearerAuth,
        summary: 'Update profile name and/or email',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' } },
          }),
        },
        responses: { 200: { description: 'Updated profile' }, 409: errorResponse, 422: errorResponse },
      },
    },
    '/api/users/me/preferences': {
      patch: {
        tags: ['Users'],
        security: bearerAuth,
        summary: 'Update theme, live refresh and favourite team preferences',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            properties: {
              theme: { type: 'string', enum: ['light', 'dark', 'system'] },
              notificationsEnabled: { type: 'boolean' },
              liveRefreshEnabled: { type: 'boolean' },
              favouriteTeamId: { type: 'string', nullable: true },
            },
          }),
        },
        responses: { 200: { description: 'Updated preferences' }, 422: errorResponse },
      },
    },
    '/api/matches': {
      get: {
        tags: ['Matches'],
        summary: 'List matches (live first), with search and status filter',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['all', 'live', 'upcoming', 'completed', 'innings_break', 'abandoned'],
              default: 'all',
            },
          },
          {
            name: 'q',
            in: 'query',
            schema: { type: 'string' },
            description: 'Search title, venue, team name or short name',
          },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 60 } },
        ],
        responses: {
          200: ok('Match list', {
            type: 'object',
            required: ['matches'],
            properties: {
              matches: { type: 'array', items: ref('MatchListItem') },
              total: { type: 'integer' },
            },
          }),
        },
      },
    },
    '/api/matches/{id}': {
      get: {
        tags: ['Matches'],
        summary: 'Match detail with live snapshot, squads and result',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'demo' }],
        responses: { 200: ok('Match detail', { type: 'object' }), 404: errorResponse },
      },
    },
    '/api/matches/{id}/balls': {
      get: {
        tags: ['Matches'],
        summary: 'Replay persisted deliveries with seq > since (ascending, never truncated)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'demo' },
          { name: 'since', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
        ],
        responses: {
          200: ok('Deliveries', {
            type: 'object',
            required: ['balls'],
            properties: { balls: { type: 'array', items: ref('Ball') } },
          }),
          422: errorResponse,
        },
      },
    },
    '/api/matches/{id}/simulate': {
      post: {
        tags: ['Matches'],
        security: bearerAuth,
        summary: 'Admin only: generate one delivery with the concurrency-safe engine',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          {
            name: 'Idempotency-Key',
            in: 'header',
            schema: { type: 'string' },
            description: 'Optional replay-safe key',
          },
        ],
        requestBody: {
          required: false,
          content: json({
            type: 'object',
            additionalProperties: false,
            properties: { idempotencyKey: { type: 'string' } },
          }),
        },
        responses: {
          200: ok('Delivery generated', {
            type: 'object',
            properties: {
              matchId: { type: 'string' },
              cycleId: { type: 'string' },
              cycleNumber: { type: 'integer' },
              seq: { type: 'integer' },
              lastSeq: { type: 'integer' },
              inningsNumber: { type: 'integer' },
              matchStatus: { type: 'string' },
              ball: ref('Ball'),
              idempotent: { type: 'boolean' },
            },
          }),
          401: errorResponse,
          403: errorResponse,
          409: errorResponse,
        },
      },
    },
    '/api/matches/{id}/scorecard': {
      get: {
        tags: ['Scorecard & Statistics'],
        summary: 'Full scorecard for the current or requested cycle',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'cycleId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: ok('Scorecard', ref('Scorecard')), 404: errorResponse },
      },
    },
    '/api/matches/{id}/stats': {
      get: {
        tags: ['Scorecard & Statistics'],
        summary: 'Over-by-over runs, progression and leaders derived from deliveries',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'cycleId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: ok('Match statistics', { type: 'object' }) },
      },
    },
    '/api/matches/{id}/commentary': {
      get: {
        tags: ['Matches'],
        summary: 'Deterministic ball-by-ball commentary (newest first)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'cycleId', in: 'query', schema: { type: 'string' } },
          { name: 'innings', in: 'query', schema: { type: 'integer', enum: [1, 2] } },
          {
            name: 'filter',
            in: 'query',
            schema: { type: 'string', enum: ['all', 'wickets', 'boundaries', 'extras'], default: 'all' },
          },
          {
            name: 'beforeSeq',
            in: 'query',
            schema: { type: 'integer' },
            description: 'Cursor: return deliveries with seq lower than this',
          },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 40 } },
        ],
        responses: { 200: ok('Commentary page', { type: 'object' }) },
      },
    },
    '/api/matches/{id}/cycles': {
      get: {
        tags: ['Matches'],
        summary: 'All match cycles (current and historical) with innings summaries',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: ok('Cycles', { type: 'object' }) },
      },
    },
    '/api/matches/{id}/partnerships': {
      get: {
        tags: ['Matches'],
        summary: 'Partnerships grouped by innings',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'cycleId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: ok('Partnerships', { type: 'object' }) },
      },
    },
    '/api/teams': {
      get: {
        tags: ['Teams'],
        summary: 'List teams with squad size and simulated win record',
        responses: {
          200: ok('Teams', { type: 'object', properties: { teams: { type: 'array', items: ref('Team') } } }),
        },
      },
    },
    '/api/teams/{id}': {
      get: {
        tags: ['Teams'],
        summary: 'Team profile, roster and recent matches (id or slug)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: ok('Team detail', { type: 'object', properties: { team: { type: 'object' } } }),
          404: errorResponse,
        },
      },
    },
    '/api/teams/{id}/players': {
      get: {
        tags: ['Teams'],
        summary: 'Team roster',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: ok('Roster', { type: 'object' }) },
      },
    },
    '/api/players/{id}': {
      get: {
        tags: ['Players'],
        summary: 'Player profile with simulated career statistics from persisted matches',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: ok('Player detail', { type: 'object', properties: { player: { type: 'object' } } }),
          404: errorResponse,
        },
      },
    },
    '/api/admin/dashboard': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Admin overview metrics from stored data',
        responses: { 200: ok('Dashboard', { type: 'object' }), 401: errorResponse, 403: errorResponse },
      },
    },
    '/api/admin/simulator/status': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Simulator status: leader heartbeat, interval, current cycle/innings/sequence',
        responses: { 200: ok('Simulator status', { type: 'object' }), 403: errorResponse },
      },
    },
    '/api/admin/simulator/start': {
      post: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Set simulator desired state to RUNNING (audited)',
        responses: { 200: ok('Simulator status', { type: 'object' }), 403: errorResponse },
      },
    },
    '/api/admin/simulator/pause': {
      post: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Pause simulator (development only, refused with 409 elsewhere)',
        responses: { 200: ok('Simulator status', { type: 'object' }), 409: errorResponse },
      },
    },
    '/api/admin/system/health': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Database, Redis and simulator health',
        responses: { 200: ok('System health', { type: 'object' }), 403: errorResponse },
      },
    },
    '/api/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Administrative audit log',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 25, maximum: 100 } },
        ],
        responses: { 200: ok('Audit logs', { type: 'object' }), 403: errorResponse },
      },
    },
    '/api/admin/teams': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'List teams (admin)',
        responses: { 200: ok('Teams', { type: 'object' }) },
      },
      post: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Create a team (audited)',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['name', 'shortName', 'primaryColor', 'secondaryColor', 'description'],
            properties: {
              name: { type: 'string' },
              shortName: { type: 'string' },
              primaryColor: { type: 'string' },
              secondaryColor: { type: 'string' },
              description: { type: 'string' },
              logoKey: { type: 'string', enum: ['hawks', 'dynamos', 'nomads', 'cobras', 'comets', 'falcons'] },
              homeVenue: { type: 'string' },
            },
          }),
        },
        responses: { 201: ok('Created', { type: 'object', properties: { team: ref('Team') } }), 409: errorResponse },
      },
    },
    '/api/admin/teams/{id}': {
      patch: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Update a team (audited)',
        responses: { 200: { description: 'Updated' } },
      },
      delete: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Delete an unused team (audited)',
        responses: { 200: { description: 'Deleted' }, 409: errorResponse },
      },
    },
    '/api/admin/players': {
      get: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'List players (optional teamId filter)',
        parameters: [{ name: 'teamId', in: 'query', schema: { type: 'string' } }],
        responses: { 200: ok('Players', { type: 'object' }) },
      },
      post: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Create a player (audited)',
        requestBody: { required: true, content: json({ type: 'object' }) },
        responses: { 201: { description: 'Created' }, 409: errorResponse },
      },
    },
    '/api/admin/players/{id}': {
      patch: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Update a player (audited)',
        responses: { 200: { description: 'Updated' } },
      },
      delete: {
        tags: ['Admin'],
        security: bearerAuth,
        summary: 'Delete a player without match records (audited)',
        responses: { 200: { description: 'Deleted' }, 409: errorResponse },
      },
    },
  },
};
