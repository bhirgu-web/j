import { SetMetadata } from "@nestjs/common";
import { KnowledgeAction } from "./knowledge-access.policy";

export const KNOWLEDGE_ACTION_KEY = "astrology_knowledge_action";
export const RequireKnowledgeAction = (action: KnowledgeAction) => SetMetadata(KNOWLEDGE_ACTION_KEY, action);
