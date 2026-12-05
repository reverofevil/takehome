/** Contract for the supplied integration; this module does not implement Meta calls or inboxes. */

/** A normalized comment supplied by the integration. */
export type CommentEvent = {
	/** Customer account that owns the post. */
	readonly customerId: string;
	/** Triggering Instagram comment. */
	readonly commentId: string;
	/** Comment author's messaging identity. */
	readonly fromId: string;
	/** Comment text. */
	readonly text: string;
};

/** A normalized direct-message event supplied by the integration. */
export type MessageEvent = {
	/** Connected customer account. */
	readonly customerId: string;
	/** Sender's messaging identity. */
	readonly fromId: string;
	/** Instagram message identifier. */
	readonly messageId: string;
	/** Message text. */
	readonly text: string;
	/** Whether the event echoes an outgoing message. */
	readonly isEcho: boolean;
	/** Whether the event reports a deletion. */
	readonly isDeleted: boolean;
};

/** Parameters for a public comment reply. */
export type ReplyToCommentRequest = {
	/** Connected account sending the reply. */
	readonly customerId: string;
	/** Comment being answered. */
	readonly commentId: string;
	/** Public reply text. */
	readonly message: string;
};

/** Parameters for the initial private reply to a comment. */
export type ReplyToDirectRequest = {
	/** Connected account sending the reply. */
	readonly customerId: string;
	/** Comment author to contact through the private-reply endpoint. */
	readonly commentId: string;
	/** Private reply text. */
	readonly text: string;
};

/** Parameters for a follow-up direct message. */
export type MessageDirectRequest = {
	/** Connected account sending the message. */
	readonly customerId: string;
	/** Recipient's Instagram messaging identity. */
	readonly recipientId: string;
	/** Follow-up text. */
	readonly text: string;
};

/** Identifier returned after a public reply. */
export type ReplyToCommentResult = {
	/** Created Instagram comment. */
	readonly id: string;
};

/** Identifiers returned after the initial private reply. */
export type ReplyToDirectResult = {
	/** Recipient's Instagram messaging identity. */
	readonly recipientId: string;
	/** Created Instagram message. */
	readonly messageId: string;
};

/** Identifiers returned after the follow-up direct message. */
export type MessageDirectResult = {
	/** Recipient's Instagram messaging identity. */
	readonly recipientId: string;
	/** Created Instagram message. */
	readonly messageId: string;
};

/** Platform operations supplied by the application, not implemented by the sample. */
export type MetaApi = {
	/** Deliver comments from the integration's existing durable inbox. */
	readonly listenComments: (onEvent: (event: CommentEvent) => Promise<void>) => Promise<void>;
	/** Deliver messages from the integration's existing durable inbox. */
	readonly listenMessages: (onEvent: (event: MessageEvent) => Promise<void>) => Promise<void>;
	/** Post the public reply. */
	readonly replyToComment: (input: ReplyToCommentRequest) => Promise<ReplyToCommentResult>;
	/** Send the initial private reply using a comment identifier. */
	readonly replyToDirect: (input: ReplyToDirectRequest) => Promise<ReplyToDirectResult>;
	/** Send a message to a user who has replied. */
	readonly messageDirect: (input: MessageDirectRequest) => Promise<MessageDirectResult>;
};
