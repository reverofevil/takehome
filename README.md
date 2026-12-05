## AI statement

Architecture was developed by me. Codex was used to
- explain how to get an account with Meta API
- do a `curl` test on how a workflow can be executed
- review the architecture
- generate code snippets that show how exactly to do queues with PG and SQS
- generate the sample of the backend

Unfortunately, could not spend much time on this :(

## Assumptions

Listen for the next comment with

```typescript
listenComments: (
    callback: (comment: CommentEvent) => Promise<void>
) => Promise<void>;

type CommentEvent = {
    // IG account id of a customer whose post this comment is on
    readonly customerId: string;
    // identifier of a comment
    readonly commentId: string;
    // text of the comment (image-only comments are assumed to be dropped)
    readonly text: string;
}
```

It's assumed that internally

- it uses an inbox of comments, ingested from a webhook
- in case of webhook endpoint or Meta API outage, events will be redelivered by Meta API during 36 hours
- if events are not delivered during 36 hours, they're either found by polling comments, or this situation is assumed to be fine from business perspective
- possible duplicate events from Meta API are handled, for example, by keeping previous events in inbox for over 36 hours and filtered out
- prior to the call of callback, comment is taken out of inbox with `FOR UPDATE SKIP LOCKED` in case it's held in PG, or SQS equivalent (`Receive`) if the expected throughput justifies pricing
- after the callback promise is resolved/rejected, lock is lifted with `COMMIT`/`ROLLBACK` (or `Delete`/`ChangeMessageVisibility`)

Similarly for direct messages,

```typescript
listenMessages: (
    callback: (comment: MessageEvent) => Promise<void>
) => Promise<void>;
```

and for sending comments / replying with DM to comments / sending DMs

```typescript
replyToComment: (input: ReplyToCommentRequest) => Promise<ReplyToCommentResult>;
replyToDirect: (input: ReplyToDirectRequest) => Promise<ReplyToDirectResult>;
messageDirect: (input: MessageDirectRequest) => Promise<MessageDirectResult>;
```

assuming that

- promise resolves or rejects based on Meta API answer
- if backend crashes during the send, the message is successfully sent, but promise was never resolved or resolution didn't persist into the database, and also sending duplicate messages is not acceptable, these persist comments/messages into an outbox, poll for whether the comment/message eventually appears, and retry the send; obviously even with sufficiently long polls there's no single-send guarantee.

Other potential problems:

- there might be two workflows of the same type started by the same customer, with a logically confusing cases on how to merge their behaviors (sending DM twice or once?); here it's assumed that there's one workflow per customer
- there might be an another workflow acting on the customer, and, depending on how rich the workflow language is, they might loop sending messages to each other
- a single IG account is assumed to be attached to a single Blotato customer
- same person can send "pricing" twice in the same thread, or in different threads, on in threads of two different customers; there's no description on how to merge such workflows in the assignment; a minimal viable solution is to limit number of workflows of the same type started by a single (non-customer) instagram account to one; alternatively, track same workflows by identifiers of messages
- under high loads (Black Friday etc) there might be higher loads than Meta API supports (750 DM replies an hour, for example), and also malicious competitors can intentionally DoS the service by toggling workflows at high rate; even though the system below is supposed to be scalable by its architecture, it also requires throttling, which requires deliberation and is taken out of scope; minimally, with the assumption list of customers is not public, it should be enough to throttle number of workflow runs per customer over a several-hour window, and throttle the messaging outbox
- workflow can stall either due to technical issues or because a person didn't want to engage with it; for observability, it's instrumental to track stats both for integrations (Meta API) and for both failure modes inside of the workflow items separately.
- workflows are assumed to be static, and thus their items can be immediately converted into tasks; workflows that can be changed either require versioning (if already started workflow of older version is allowed to complete as is), opportunistic migration (if later items are edited, we can populate them at the completion of blocking items) or more advanced migration

## Architecture

There is a `task` table that keeps the queue of workflow items to be executed. Every `task` in the table has
- `id` - UUID of the workflow task instance
- `workflowId` - UUID of the workflow instance
- `dependsOn` - which other task `id` has to be `done` before this task can be started
- `commentId` - which triggering comment this execution belongs to
- `type` - which operation to execute
- `status` - whether it is ready for execution or done
- `inputs` - `jsonb` with parameters for this task
- `result` - `jsonb` with the result of this task

where `type` is one of
- `replyToComment` - Reply to the comment with «Sent you a DM!»
- `replyToDirect` - Send the user a DM asking for their email address.
- `waitForEmail` - Wait for the user to respond.
- `messageDirect` - Once an email address is received, send them another DM containing a link.

and `status` is
- `todo` - task to be executed
- `lock` - task is being executed
- `done` - task was finished
- `void` - during task execution it was found that the workflow is disabled, user's token was revoked, post or comment was deleted, author of the "pricing" message disabled the account, renamed it, closed DMs etc.

Retries are intentionally not described here for simplicity. If a task constantly fails and returns to `todo` state, it can be immediately executed again, and this loop might block the service. Failed tasks should get a `fail` status, possibly with a "try number" or "run at" time, so that retries can be execute with a backoff.

Similarly to `listenComments`, there should be a `listenTasks`:

```typescript
listenTasks: (
    callback: (comment: TaskEvent) => Promise<void>
) => Promise<void>;
```

that similarly does a `LISTEN` and also polls the table for new `todo` entries.

Worker(s) run:

- `listenComments`, and when the comment with "pricing" arrives, adds to a table tasks for every workflow item in `todo` status. `replyToComment` and `replyToDirect` are best started in parallel, without a dependency assumed by the assignment, because from a business perspective `replyToDirect` is more valuable
- `listenMessages`, and queries for every `waitForEmail` task in `todo` state that belongs to a chat between a customer account and a person we previously replied to. If it is not blocked by its corresponding `replyToDirect`, the workflow is moved further, otherwise the message is stored in `waitForEmail`'s `inputs`.
- `listenTasks`, queries `todo` non-blocked tasks of the corresponding type, and executes them.

Concretely,
- `replyToComment` task is locked, `replyToComment` API is called, and depending on the result of the call the task is moved to `todo`, `done` or `void` state.
- same for `replyToDirect` and `messageDirect`
- `waitForEmail` task is handled if there is a persisted message in its `inputs`. This is done, so that if a message with an email arrives before `replyToDirect` is marked `done`, it still counts.

There's probably a better treatment on the side of API for these join ("run `replyTo*` in parallel") and meet ("wait both email message and `replyToDirect`"), yet under time pressure I couldn't find it. Probably, storing messages and comments in the same inbox as tasks might make sense.

## Code organization

A shared `createBox` factory should supply
- `listen*` APIs that handle transactions under the hood
- corresponding notifying insertion queries

Transactional wrapper around Meta API is assumed to be supplied by `meta.ts` with `export declare const meta: MetaApi`.

Listeners can be run by a single worker, but for observability and scalability reasons it's best to keep them in separate files, completely independent of each other, with a separate entry point that imports them. When the system scales so that a single worker is not enough, or if CPU/RAM graphs are too chaotic to understand execution of which of workflow items contributes to them, it's best to separate them.

No further code organization was done, such as separating PG queries into a typed layer, migration tooling, abstracting workflow tasks to be reusable etc.
