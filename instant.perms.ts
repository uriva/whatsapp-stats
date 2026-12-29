import type { InstantRules } from "@instantdb/react";

const rules = {
  $default: {
    allow: {
      $default: "false",
    },
  },
  attrs: {
    allow: {
      $default: "false",
      create: "false",
    },
  },
  $users: {
    allow: {
      view: "auth.id != null && auth.id == data.id",
      create: "auth.id != null && auth.id == data.id",
      update: "false",
      delete: "false",
    },
  },
  snapshots: {
    allow: {
      view: "isOwner || hasShareCode",
      create:
        "auth.id != null && data.ownerId == auth.id && data.shareCode != null && size(data.shareCode) >= 22",
      update: "false",
      delete: "isOwner",
    },
    bind: {
      isOwner: "auth.id != null && data.ownerId != null && auth.id == data.ownerId",
      hasShareCode:
        "ruleParams.shareCode != null && ruleParams.shareCode != '' && data.shareCode != null && ruleParams.shareCode == data.shareCode",
    },
    fields: {
      ownerId: "isOwner",
    },
  },
  reactions: {
    allow: {
      view: "isSnapshotOwner || hasSnapshotShareCode",
      create:
        "size(data.ref('snapshot.id')) == 1 && (isSnapshotOwner || hasSnapshotShareCode)",
      update: "false",
      delete: "isSnapshotOwner",
    },
    bind: {
      isSnapshotOwner: "auth.id != null && auth.id in data.ref('snapshot.ownerId')",
      hasSnapshotShareCode:
        "ruleParams.shareCode != null && ruleParams.shareCode != '' && ruleParams.shareCode in data.ref('snapshot.shareCode')",
    },
  },
} satisfies InstantRules;

export default rules;
