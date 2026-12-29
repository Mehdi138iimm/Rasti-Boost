# Example optimization profiles

These files document the profile model used by RASTI BOOST. They are **reference templates**:
the application stores profiles in SQLite (`rasti.db`) and does not import these files
automatically. Recreate them in **Optimization Profiles → New profile**, or seed them through
the `create_profile` command.

Schema (`NewProfile`):

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | string | Display name |
| `mode` | `safe` \| `balanced` \| `advanced` | Optimization mode used while the profile is active |
| `targets` | string[] | Executable names that may have their priority lowered. Only processes that are also in the app's approved-targets list and not protected can ever be affected |
| `overlays` | string[] | Overlay ids to manage (ids come from the overlay registry: `discord`, `steam`, `xbox_game_bar`, `nvidia`, `amd`, `msi_afterburner`, `rtss`, `obs`, `overwolf`, `teamspeak_overlay`) |
| `auto_apply` | bool | Apply the plan automatically when the associated game starts (still subject to the global "require approval" setting) |
| `notes` | string | Free-form note shown on the profile card |

Rules that always hold, regardless of profile contents:

- Protected processes (Windows core, kernel, security, audio, network, anti-cheat, launchers, allowlist) are never modified.
- Games and unknown processes are never modified.
- `REALTIME` priority is refused everywhere.
- Overlays whose `management_supported` is `false` (for example Steam) are ignored by the plan builder.
