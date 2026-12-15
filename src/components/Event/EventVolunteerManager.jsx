import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { Search, UserPlus, RefreshCw, Trash2, Users, Sparkles, Check, X } from "lucide-react";

const extractInitials = (name = "") => {
  const words = String(name)
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    const clean = words[0].toUpperCase();
    if (clean.length >= 2) return clean.slice(0, 2);
    return `${clean}X`;
  }
  return "VL";
};

const generateLocalUniqueCode = (name, existingCodes) => {
  const initials = extractInitials(name);
  const used = new Set(existingCodes.map((c) => String(c || "").toUpperCase()));

  for (let i = 0; i < 120; i++) {
    const num = String(Math.floor(10 + Math.random() * 90));
    const candidate = `${initials}${num}`;
    if (!used.has(candidate)) return candidate;
  }
  for (let n = 0; n < 100; n++) {
    const candidate = `${initials}${String(n).padStart(2, "0")}`;
    if (!used.has(candidate)) return candidate;
  }
  let counter = 100;
  while (used.has(`${initials}${counter}`)) counter += 1;
  return `${initials}${counter}`;
};

export default function EventVolunteerManager({
  eventId = null,
  volunteers = [],
  setVolunteers,
  immediate = false,
  onVolunteersChanged,
}) {
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingCodeId, setEditingCodeId] = useState(null);
  const [editingCodeValue, setEditingCodeValue] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingUsers(true);
      try {
        const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/users/all`, {
          withCredentials: true,
        });
        if (active) {
          setAllUsers(res.data?.users || []);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to load volunteer records");
      } finally {
        if (active) setLoadingUsers(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // In immediate mode (used in Admin modal after creation), load event volunteers directly
  useEffect(() => {
    if (!immediate || !eventId) return;
    let active = true;
    (async () => {
      setLoadingAssigned(true);
      try {
        const res = await axios.get(
          `${import.meta.env.VITE_API_URL}/api/events/${eventId}/volunteers`,
          { withCredentials: true }
        );
        if (active && setVolunteers) {
          const normalized = (res.data?.volunteers || []).map((v) => ({
            _id: v._id,
            volunteerId: v.volunteerId?._id || v.volunteerId,
            volunteerName: v.volunteerId?.name || v.volunteerName,
            volunteerEmail: v.volunteerId?.email || v.volunteerEmail,
            volunteerRollNo: v.volunteerId?.rollno || v.volunteerRollNo || "",
            userType: v.volunteerId?.userType || "member",
            referralCode: v.referralCode,
          }));
          setVolunteers(normalized);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to load event volunteers");
      } finally {
        if (active) setLoadingAssigned(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [immediate, eventId, setVolunteers]);

  const assignedVolunteerIds = useMemo(
    () => new Set(volunteers.map((v) => String(v.volunteerId))),
    [volunteers]
  );

  const filteredAvailableUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUsers
      .filter((u) => !assignedVolunteerIds.has(String(u._id)))
      .filter((u) => {
        if (!q) return true;
        return (
          (u.name || "").toLowerCase().includes(q) ||
          (u.email || "").toLowerCase().includes(q) ||
          (u.rollno || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [allUsers, assignedVolunteerIds, searchQuery]);

  const handleAddVolunteer = async (userObj) => {
    if (assignedVolunteerIds.has(String(userObj._id))) return;

    if (immediate && eventId) {
      setBusyId(userObj._id);
      try {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/events/${eventId}/volunteers`,
          { volunteerId: userObj._id },
          { withCredentials: true }
        );
        const created = res.data?.volunteer;
        if (created && setVolunteers) {
          setVolunteers((prev) => [
            ...prev,
            {
              _id: created._id,
              volunteerId: created.volunteerId?._id || created.volunteerId,
              volunteerName: created.volunteerId?.name || created.volunteerName,
              volunteerEmail: created.volunteerId?.email || created.volunteerEmail,
              volunteerRollNo: created.volunteerId?.rollno || created.volunteerRollNo || "",
              userType: created.volunteerId?.userType || userObj.userType,
              referralCode: created.referralCode,
            },
          ]);
        }
        toast.success(`Added ${userObj.name} (${created?.referralCode})`);
        onVolunteersChanged?.();
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to add volunteer");
      } finally {
        setBusyId(null);
      }
      return;
    }

    const existingCodes = volunteers.map((v) => v.referralCode);
    const code = generateLocalUniqueCode(userObj.name, existingCodes);
    setVolunteers((prev) => [
      ...prev,
      {
        volunteerId: userObj._id,
        volunteerName: userObj.name,
        volunteerEmail: userObj.email,
        volunteerRollNo: userObj.rollno || "",
        userType: userObj.userType,
        referralCode: code,
      },
    ]);
  };

  const handleRegenerateCode = async (vol) => {
    if (immediate && eventId && vol._id) {
      setBusyId(vol._id);
      try {
        const res = await axios.put(
          `${import.meta.env.VITE_API_URL}/api/events/${eventId}/volunteers/${vol._id}`,
          { regenerate: true },
          { withCredentials: true }
        );
        const updated = res.data?.volunteer;
        setVolunteers((prev) =>
          prev.map((item) =>
            item._id === vol._id ? { ...item, referralCode: updated.referralCode } : item
          )
        );
        toast.success(`New code: ${updated.referralCode}`);
        onVolunteersChanged?.();
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to regenerate referral code");
      } finally {
        setBusyId(null);
      }
      return;
    }

    const otherCodes = volunteers.map((v) => v.referralCode);
    const nextCode = generateLocalUniqueCode(vol.volunteerName, otherCodes);
    setVolunteers((prev) =>
      prev.map((item) =>
        String(item.volunteerId) === String(vol.volunteerId)
          ? { ...item, referralCode: nextCode }
          : item
      )
    );
  };

  const handleSaveEditedCode = async (vol) => {
    const clean = editingCodeValue.trim().toUpperCase();
    if (!clean) {
      toast.error("Referral code cannot be empty");
      return;
    }

    const duplicate = volunteers.some(
      (item) =>
        String(item.volunteerId) !== String(vol.volunteerId) &&
        String(item.referralCode || "").toUpperCase() === clean
    );
    if (duplicate) {
      toast.error(`Referral code "${clean}" is already assigned in this event`);
      return;
    }

    if (immediate && eventId && vol._id) {
      setBusyId(vol._id);
      try {
        const res = await axios.put(
          `${import.meta.env.VITE_API_URL}/api/events/${eventId}/volunteers/${vol._id}`,
          { referralCode: clean },
          { withCredentials: true }
        );
        const updated = res.data?.volunteer;
        setVolunteers((prev) =>
          prev.map((item) =>
            item._id === vol._id ? { ...item, referralCode: updated.referralCode } : item
          )
        );
        setEditingCodeId(null);
        toast.success("Referral code updated");
        onVolunteersChanged?.();
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to update referral code");
      } finally {
        setBusyId(null);
      }
      return;
    }

    setVolunteers((prev) =>
      prev.map((item) =>
        String(item.volunteerId) === String(vol.volunteerId)
          ? { ...item, referralCode: clean }
          : item
      )
    );
    setEditingCodeId(null);
  };

  const handleRemoveVolunteer = async (vol) => {
    if (immediate && eventId && vol._id) {
      setBusyId(vol._id);
      try {
        await axios.delete(
          `${import.meta.env.VITE_API_URL}/api/events/${eventId}/volunteers/${vol._id}`,
          { withCredentials: true }
        );
        setVolunteers((prev) => prev.filter((item) => item._id !== vol._id));
        toast.success("Volunteer removed from event");
        onVolunteersChanged?.();
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to remove volunteer");
      } finally {
        setBusyId(null);
      }
      return;
    }

    setVolunteers((prev) =>
      prev.filter((item) => String(item.volunteerId) !== String(vol.volunteerId))
    );
  };

  return (
    <div className="space-y-4 bg-[#0F1A24] border border-teal-500/30 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-teal-400" />
          <h4 className="text-sm font-bold text-teal-300 font-mono uppercase tracking-wider">
            Event Volunteers ({volunteers.length})
          </h4>
        </div>
        <span className="text-[11px] text-gray-400 font-mono">
          Codes are unique to this event only
        </span>
      </div>

      {/* Volunteer Search / Picker */}
      <div className="space-y-2">
        <label className="block text-xs font-mono text-gray-400">
          Select Volunteers (by Name, Email ID, or Roll No)
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search volunteer by name, email, or roll number..."
            className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#182430] border border-gray-600 focus:ring-2 focus:ring-teal-400 outline-none text-sm text-white"
          />
        </div>

        <div className="max-h-44 overflow-y-auto rounded-lg border border-gray-700/80 bg-[#131F2B] divide-y divide-gray-800">
          {loadingUsers ? (
            <p className="p-3 text-xs text-gray-400 font-mono">Loading users...</p>
          ) : filteredAvailableUsers.length === 0 ? (
            <p className="p-3 text-xs text-gray-400 font-mono">
              No matching available volunteers found.
            </p>
          ) : (
            filteredAvailableUsers.map((u) => (
              <div
                key={u._id}
                className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-teal-500/5 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white truncate">
                      {u.name}
                    </span>
                    {u.userType === "member" && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-teal-500/15 text-teal-300 border border-teal-500/30">
                        Member
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-mono truncate">
                    {u.email} {u.rollno ? `• ${u.rollno}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === u._id}
                  onClick={() => handleAddVolunteer(u)}
                  className="px-3 py-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-300 text-xs font-mono font-bold flex items-center gap-1 flex-shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {busyId === u._id ? "Adding..." : "Add"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Assigned Volunteers List */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-mono text-gray-400">
          <Sparkles className="w-3.5 h-3.5 text-teal-400" />
          <span>Assigned Volunteers & Referral Codes</span>
        </div>

        {loadingAssigned ? (
          <p className="text-xs text-gray-400 font-mono py-2">Loading assigned volunteers...</p>
        ) : volunteers.length === 0 ? (
          <p className="text-xs text-gray-500 font-mono py-3 text-center border border-dashed border-gray-700 rounded-lg">
            No volunteers assigned to this event yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-700/80">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#182430] text-gray-400 font-mono uppercase">
                <tr>
                  <th className="px-3 py-2">Volunteer</th>
                  <th className="px-3 py-2">Email / ID</th>
                  <th className="px-3 py-2">Referral Code</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 bg-[#111B24]">
                {volunteers.map((vol) => {
                  const rowKey = vol._id || vol.volunteerId;
                  const isEditing = editingCodeId === rowKey;
                  const isBusy = busyId === vol._id;
                  return (
                    <tr key={rowKey} className="hover:bg-white/[0.02]">
                      <td className="px-3 py-2.5 text-white font-semibold whitespace-nowrap">
                        {vol.volunteerName}
                      </td>
                      <td className="px-3 py-2.5 text-gray-400 font-mono">
                        <div className="truncate max-w-[180px]">{vol.volunteerEmail}</div>
                        {vol.volunteerRollNo && (
                          <div className="text-[10px] text-gray-500">ID: {vol.volunteerRollNo}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editingCodeValue}
                              onChange={(e) => setEditingCodeValue(e.target.value.toUpperCase())}
                              className="w-24 px-2 py-1 rounded bg-[#0F1A24] border border-teal-400 text-teal-300 font-mono font-bold uppercase focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveEditedCode(vol)}
                              className="p-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                              title="Save Code"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCodeId(null)}
                              className="p-1 rounded bg-gray-700/60 text-gray-300 hover:bg-gray-700 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCodeId(rowKey);
                              setEditingCodeValue(vol.referralCode);
                            }}
                            title="Click to edit referral code"
                            className="px-2.5 py-1 rounded bg-teal-500/15 border border-teal-500/40 text-teal-300 font-mono font-bold tracking-wider hover:bg-teal-500/25 cursor-pointer"
                          >
                            {vol.referralCode}
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegenerateCode(vol)}
                            title="Regenerate unique referral code"
                            className="p-1.5 rounded bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveVolunteer(vol)}
                            title="Remove volunteer from event"
                            className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
