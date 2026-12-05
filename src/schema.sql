CREATE TABLE IF NOT EXISTS task (
    id uuid PRIMARY KEY,
    "workflowId" uuid NOT NULL,
    "dependsOn" uuid REFERENCES task (id),
    "commentId" text NOT NULL,
    type text NOT NULL,
    status text NOT NULL DEFAULT 'todo',
    inputs jsonb NOT NULL,
    result jsonb,
    UNIQUE ("workflowId", type)
);

CREATE INDEX IF NOT EXISTS "taskReady" ON task (type, id) WHERE status = 'todo';
CREATE INDEX IF NOT EXISTS "taskConversation" ON task (
    (inputs ->> 'customerId'), (inputs ->> 'recipientId')
) WHERE type = 'waitForEmail' AND status = 'todo';

-- One run per triggering comment, including inbox replay after a lost acknowledgment.
CREATE UNIQUE INDEX IF NOT EXISTS "taskTrigger" ON task (
    (inputs ->> 'customerId'), "commentId"
) WHERE type = 'replyToComment';
