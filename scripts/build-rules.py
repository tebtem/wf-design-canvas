"""Writes database.rules.json. Edit the rules here: the helpers keep the long expressions consistent.

Run: python3 scripts/build-rules.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Who may host workshops. Shared with the app (src/workshop/config.ts) so both agree.
ALLOW = json.loads((ROOT / "src/workshop/host-allowlist.json").read_text())

S = "root.child('sessions/' + $code + '"
LIVE = f"{S}/meta/expiresAt').val() > now"
CAN_VIEW = f"{S}/meta/canView').val() === true"
# Someone who returned on a new device acts as their original participant id (pid).
ALIAS = f"{S}/aliases/' + auth.uid + '/pid').val()"
ME = f"(auth.uid === $uid || {ALIAS} === $uid)"
MEMBER = f"({S}/members/' + auth.uid).exists() || {S}/aliases/' + auth.uid).exists())"
SIGNED_IN = "auth != null"
CODE8 = "/^[A-HJKMNP-Z2-9]{8}$/"
NEW_ROOT = "newData.parent().parent()"

def _escape(text):
    return re.sub(r"([.])", r"[\1]", text)

_domains = "|".join(_escape(d.lower()) for d in ALLOW["domains"])
_emails = " || ".join(f"auth.token.email === '{e.lower()}'" for e in ALLOW["emails"])
# Hosts sign in with an email link (which verifies the address) and must be on the allowlist.
HOST_ALLOWED = (
    "(auth.token.email_verified === true && "
    f"(auth.token.email.matches(/^[^@]+@({_domains})$/) || {_emails}))"
)

# Co-facilitating: the workshop's creator or any approved facilitator has the host view.
HOST = f"({S}/meta/facilitator').val() === auth.uid || {HOST_ALLOWED})"

# Facilitator canvases ("team"): emails are stored as database keys with "." written as ",".
MY_KEY = "auth.token.email.toLowerCase().replace('.', ',')"
_kdomains = "|".join(d.lower().replace(".", ",") for d in ALLOW["domains"])
_kemails = " || ".join(f"$email === '{e.lower().replace('.', ',')}'" for e in ALLOW["emails"])
# A facilitator canvas can only be shared with (and listed for) emails on the allowlist.
KEY_ALLOWED = f"($email.matches(/^[^@]+@({_kdomains})$/) || {_kemails})"
T = "root.child('team/' + $id + '"
T_OWNER = f"{T}/owner').val() === auth.uid"
T_MEMBER = f"({SIGNED_IN} && {HOST_ALLOWED} && ({T_OWNER} || {T}/members/' + {MY_KEY}).exists()))"
# One person edits a shared canvas at a time. A lock idle for 30 seconds can be taken over.
LOCK_IDLE = 30000
NEW_LOCK = "newData.parent().child('lock"
LOCK_OK = f"(!{NEW_LOCK}').exists() || {NEW_LOCK}/uid').val() === auth.uid || {NEW_LOCK}/at').val() < now - {LOCK_IDLE})"

def all_of(*parts):
    return " && ".join(parts)

rules = {
  "rules": {
    "sessions": {
      ".indexOn": ["meta/expiresAt"],
      "$code": {
        ".validate": "$code.matches(/^[A-HJKMNP-Z2-9]{6}$/)",
        ".write": f"auth != null && !newData.exists() && (data.child('meta/facilitator').val() === auth.uid || {HOST_ALLOWED} || data.child('meta/expiresAt').val() < now)",

        "meta": {
          ".read": "auth != null && data.child('expiresAt').val() > now",
          ".write": f"auth != null && newData.exists() && ((!data.exists() && newData.child('facilitator').val() === auth.uid && {HOST_ALLOWED}) || ((data.child('facilitator').val() === auth.uid || {HOST_ALLOWED}) && data.child('expiresAt').val() > now))",
          ".validate": "newData.hasChildren(['title', 'facilitator', 'createdAt', 'expiresAt', 'canView'])",
          "title": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 80"},
          "facilitator": {".validate": "!data.exists() || newData.val() === data.val()"},
          "createdAt": {".validate": "data.exists() ? newData.val() === data.val() : newData.val() === now"},
          "expiresAt": {".validate": "newData.isNumber() && (data.exists() ? newData.val() === data.val() : (newData.val() > now && newData.val() <= now + 7776000000))"},
          "canView": {".validate": "newData.isBoolean()"},
          "step": {".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 4 && newData.val() % 1 === 0"},
          "spotlight": {
            ".validate": "newData.hasChildren(['uid', 'name'])",
            "uid": {".validate": "newData.isString() && newData.val().length <= 128"},
            "name": {".validate": "newData.isString() && newData.val().length <= 60"},
            "$other": {".validate": False},
          },
          "$other": {".validate": False},
        },

        "members": {
          ".read": all_of(SIGNED_IN, LIVE, f"({HOST} || ({MEMBER} && {CAN_VIEW}))"),
          "$uid": {
            ".read": all_of(SIGNED_IN, ME),
            ".write": all_of(SIGNED_IN, "auth.uid === $uid", "newData.exists()", LIVE, f"!({HOST})"),
            ".validate": "newData.hasChildren(['name', 'joinedAt'])",
            "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 60"},
            "joinedAt": {".validate": "newData.isNumber() && newData.val() <= now"},
            "$other": {".validate": False},
          },
        },

        "canvases": {
          ".read": all_of(SIGNED_IN, LIVE, f"({HOST} || ({MEMBER} && {CAN_VIEW}))"),
          "$uid": {
            ".read": all_of(SIGNED_IN, LIVE, f"({ME} || ({MEMBER} && {S}/meta/spotlight/uid').val() === $uid))"),
            ".write": all_of(SIGNED_IN, ME, "newData.exists()", LIVE, f"{S}/members/' + $uid).exists()"),
            ".validate": "newData.hasChildren(['state', 'updatedAt'])",
            "state": {".validate": "newData.isString() && newData.val().length <= 300000"},
            "updatedAt": {".validate": "newData.val() === now"},
            "$other": {".validate": False},
          },
        },

        "comments": {
          ".read": all_of(SIGNED_IN, LIVE, HOST),
          "$uid": {
            ".read": all_of(SIGNED_IN, ME, LIVE),
            "$cid": {
              ".write": all_of(SIGNED_IN, HOST, LIVE),
              ".validate": "newData.hasChildren(['text', 'createdAt'])",
              "text": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 1000"},
              "cellId": {".validate": "newData.isString() && newData.val().length <= 40"},
              "createdAt": {".validate": "data.exists() ? newData.val() === data.val() : newData.val() === now"},
              "$other": {".validate": False},
            },
          },
        },

        # Who is connected right now, for the host's "online" count. Each person marks only themselves.
        "presence": {
          ".read": all_of(SIGNED_IN, LIVE, HOST),
          "$uid": {
            ".write": all_of(SIGNED_IN, ME, LIVE, f"(!newData.exists() || {S}/members/' + $uid).exists())"),
            ".validate": "newData.val() === true",
          },
        },

        # Rejoin codes: rejoin/<code> points to the participant's original id. Readable one code at a
        # time (never listed), so only someone holding the code can find their canvas.
        "rejoin": {
          "$key": {
            ".read": all_of(SIGNED_IN, LIVE),
            ".write": all_of(
              SIGNED_IN, "!data.exists()", "newData.val() === auth.uid", LIVE,
              f"{NEW_ROOT}.child('rejoinKeys/' + auth.uid).val() === $key",
              f"{NEW_ROOT}.child('members/' + auth.uid).exists()",
            ),
            ".validate": f"$key.matches({CODE8}) && newData.isString()",
          },
        },
        # Each participant's own code, for them and the host.
        "rejoinKeys": {
          ".read": all_of(SIGNED_IN, LIVE, HOST),
          "$uid": {
            ".read": all_of(SIGNED_IN, LIVE, ME),
            ".write": all_of(
              SIGNED_IN, "auth.uid === $uid", "!data.exists()", LIVE,
              f"{NEW_ROOT}.child('rejoin/' + newData.val()).val() === auth.uid",
            ),
            ".validate": f"newData.isString() && newData.val().matches({CODE8})",
          },
        },
        # A new device that entered a valid rejoin code.
        "aliases": {
          "$uid": {
            ".read": all_of(SIGNED_IN, "auth.uid === $uid"),
            ".write": all_of(SIGNED_IN, "auth.uid === $uid", "newData.exists()", LIVE, f"!({HOST})"),
            ".validate": f"newData.hasChildren(['pid', 'key']) && newData.child('key').val().matches({CODE8}) && {S}/rejoin/' + newData.child('key').val()).val() === newData.child('pid').val()",
            "pid": {".validate": "newData.isString()"},
            "key": {".validate": "newData.isString()"},
            "$other": {".validate": False},
          },
        },

        "$other": {".validate": False},
      },
    },

    # Free accounts: up to three saved canvases each, readable and writable only by their owner.
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid && auth.token.email_verified === true",
        # Deleting your account removes everything at once.
        ".write": "auth != null && auth.uid === $uid && !newData.exists()",
        "canvases": {
          "$slot": {
            ".write": "auth != null && auth.uid === $uid && auth.token.email_verified === true",
            ".validate": "$slot.matches(/^c[123]$/) && newData.hasChildren(['state', 'updatedAt'])",
            "state": {".validate": "newData.isString() && newData.val().length <= 300000"},
            "name": {".validate": "newData.isString() && newData.val().length <= 120"},
            "updatedAt": {".validate": "newData.val() === now"},
            # A workshop canvas saved to the account: the workshop code it stays linked to.
            "workshop": {".validate": "newData.isString() && newData.val().matches(/^[A-Z0-9]{6}$/)"},
            "$other": {".validate": False},
          },
        },
        "$other": {".validate": False},
      },
    },

    # Facilitators: unlimited canvases, shared with other facilitators. Owner shares and deletes;
    # anyone shared on it reads it, and edits it while holding the lock.
    "team": {
      "$id": {
        ".read": T_MEMBER,
        ".write": f"{SIGNED_IN} && {HOST_ALLOWED} && (data.exists() ? data.child('owner').val() === auth.uid : newData.child('owner').val() === auth.uid)",
        ".validate": "$id.matches(/^[A-Za-z0-9_-]{6,40}$/) && newData.hasChildren(['owner', 'state', 'updatedAt'])",
        "owner": {".validate": "newData.isString() && (!data.exists() || newData.val() === data.val())"},
        "ownerEmail": {".validate": "newData.isString() && newData.val().length <= 254"},
        "name": {".write": T_MEMBER, ".validate": "newData.isString() && newData.val().length <= 120"},
        "state": {".write": T_MEMBER, ".validate": f"newData.isString() && newData.val().length <= 300000 && {LOCK_OK}"},
        "updatedAt": {".write": T_MEMBER, ".validate": "newData.val() === now"},
        "members": {
          "$email": {
            # Anyone shared on a canvas can remove themselves.
            ".write": f"{SIGNED_IN} && auth.token.email_verified === true && $email === {MY_KEY} && !newData.exists()",
            ".validate": f"newData.val() === true && {KEY_ALLOWED}",
          },
        },
        "lock": {
          ".write": f"{T_MEMBER} && (newData.exists() || data.child('uid').val() === auth.uid || data.child('at').val() < now - {LOCK_IDLE})",
          ".validate": f"newData.hasChildren(['uid', 'email', 'at']) && (!data.exists() || data.child('uid').val() === auth.uid || data.child('at').val() < now - {LOCK_IDLE})",
          "uid": {".validate": "newData.val() === auth.uid"},
          "email": {".validate": "newData.isString() && newData.val().length <= 254"},
          "at": {".validate": "newData.val() === now"},
          "$other": {".validate": False},
        },
        "presence": {
          "$uid": {
            ".write": f"auth.uid === $uid && {T_MEMBER}",
            ".validate": "newData.hasChildren(['email', 'at'])",
            "email": {".validate": "newData.isString() && newData.val().length <= 254"},
            "at": {".validate": "newData.val() === now"},
            "$other": {".validate": False},
          },
        },
        "$other": {".validate": False},
      },
    },

    # Which facilitator canvases each facilitator can open (their own and ones shared with them).
    "teamIndex": {
      "$email": {
        ".read": f"{SIGNED_IN} && {HOST_ALLOWED} && $email === {MY_KEY}",
        "$id": {
          # You keep your own list; a canvas's owner adds and removes the people they share with.
          ".write": f"{SIGNED_IN} && {HOST_ALLOWED} && ($email === {MY_KEY} || root.child('team/' + $id + '/owner').val() === auth.uid || newData.parent().parent().parent().child('team/' + $id + '/owner').val() === auth.uid)",
          ".validate": f"newData.val() === true && {KEY_ALLOWED}",
        },
      },
    },

    # Each host's own list of workshops, so they can reopen them from any device.
    "hosts": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        "$code": {
          ".write": f"auth != null && auth.uid === $uid && (!newData.exists() || newData.parent().parent().parent().child('sessions/' + $code + '/meta/facilitator').val() === auth.uid || (newData.parent().parent().parent().child('sessions/' + $code + '/meta').exists() && {HOST_ALLOWED}))",
          ".validate": "newData.isNumber()",
        },
      },
    },

    "expiries": {
      ".read": False,
      ".indexOn": ".value",
      "$code": {
        ".write": f"auth != null && (newData.exists() ? (!data.exists() && newData.parent().parent().child('sessions/' + $code + '/meta/facilitator').val() === auth.uid && newData.val() === newData.parent().parent().child('sessions/' + $code + '/meta/expiresAt').val()) : (data.val() < now || root.child('sessions/' + $code + '/meta/facilitator').val() === auth.uid || {HOST_ALLOWED}))",
        ".validate": "newData.isNumber()",
      },
    },
  }
}

out = ROOT / "database.rules.json"
out.write_text(json.dumps(rules, indent=2) + "\n")
print(f"Wrote {out.name}")
