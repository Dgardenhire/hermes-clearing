"""0.2: drafting mode, keepers and practice drills, in the store and through the routes."""
import unittest

from _load import HTTPException, ROOT, api, fake_model, reset, run, store


class DraftingTest(unittest.TestCase):
    def setUp(self):
        reset()

    def test_a_piece_starts_out_not_drafting(self):
        p = store.create_piece("A", "Some words.")
        self.assertFalse(p["drafting"])
        self.assertFalse(store.list_pieces()[0]["drafting"])

    def test_drafting_on_then_done_keeps_a_version_and_the_new_words(self):
        p = store.create_piece("Letter", "First draft.")
        on = store.set_drafting(p["id"], True)
        self.assertTrue(on["drafting"])
        self.assertNotIn("body", on)
        before = len(store.list_versions(p["id"]))
        done = store.set_drafting(p["id"], False, body="First draft. And the rest of it, typed while drafting.")
        self.assertFalse(done["drafting"])
        versions = store.list_versions(p["id"])
        self.assertEqual(len(versions), before + 1)
        self.assertEqual(versions[0]["reason"], "drafted")
        self.assertEqual(versions[0]["label"], "Done drafting")
        self.assertEqual(versions[0]["words"], 10)
        self.assertEqual(store.get_piece(p["id"])["body"], "First draft. And the rest of it, typed while drafting.")

    def test_drafting_survives_a_restart_and_done_twice_keeps_one_version(self):
        p = store.create_piece("Letter", "Words here.")
        store.set_drafting(p["id"], True)
        store.reset_for_tests()  # Hermes restarted
        self.assertTrue(store.get_piece(p["id"])["drafting"])
        store.set_drafting(p["id"], False)
        store.set_drafting(p["id"], False)  # a second Done changes nothing
        self.assertEqual([v["reason"] for v in store.list_versions(p["id"])].count("drafted"), 1)

    def test_drafting_will_not_start_while_the_editor_reads_or_in_the_trash(self):
        p = store.create_piece("Busy", "Words.")
        store.add_pass(p["id"], "read", "read", {"q": "x"})
        with self.assertRaises(ValueError):
            store.set_drafting(p["id"], True)
        q = store.create_piece("Gone", "Words.")
        store.trash_piece(q["id"])
        with self.assertRaises(ValueError):
            store.set_drafting(q["id"], True)

    def test_the_editor_is_refused_while_drafting(self):
        fake_model()
        p = store.create_piece("Letter", "The budget memo calls it a modest efficiency.")
        store.set_drafting(p["id"], True)
        with self.assertRaises(HTTPException) as cm:
            run(api.post_pass({"piece_id": p["id"], "target": "read"}))
        self.assertEqual(cm.exception.status_code, 400)
        self.assertIn("drafting", cm.exception.detail)
        self.assertIn("I'm done", cm.exception.detail)
        with self.assertRaises(HTTPException) as cm:
            run(api.post_coach({"piece_id": p["id"], "quote": "modest efficiency", "item": "x"}))
        self.assertIn("drafting", cm.exception.detail)
        self.assertEqual(store.running_pass(p["id"]), None)  # nothing started, nothing sent
        run(api.post_drafting(p["id"], {"on": False}))
        started = run(api.post_pass({"piece_id": p["id"], "target": "read"}))  # after Done the editor runs again
        self.assertEqual(started["status"], "running")
        for task in list(api._jobs.values()):
            task.cancel()

    def test_the_drafting_route_and_the_state_the_page_loads(self):
        p = store.create_piece("Letter", "Words.")
        out = run(api.post_drafting(p["id"], {"on": True}))
        self.assertTrue(out["drafting"])
        state = run(api.get_state())
        current = state["current"] if state["current"]["id"] == p["id"] else store.get_piece(p["id"])
        self.assertTrue(current["drafting"])
        done = run(api.post_drafting(p["id"], {"on": False, "title": "Letter, again", "body": "Words. More words."}))
        self.assertFalse(done["drafting"])
        self.assertEqual(store.get_piece(p["id"])["title"], "Letter, again")


class KeepersTest(unittest.TestCase):
    def setUp(self):
        reset()

    def test_keep_list_and_where_it_came_from(self):
        a = store.create_piece("Council letter", "x")
        k1 = store.add_keeper("  The room counts   everyone else.\n", a["id"])
        k2 = store.add_keeper("A sentence typed straight into the list.")
        self.assertEqual(k1["text"], "The room counts everyone else.")
        self.assertEqual((k1["piece_title"], k1["piece_id"], k1["words"]), ("Council letter", a["id"], 5))
        self.assertEqual((k2["piece_title"], k2["piece_id"]), ("", None))
        self.assertEqual([k["id"] for k in store.list_keepers()], [k2["id"], k1["id"]])  # newest first

    def test_a_piece_with_no_title_is_called_untitled(self):
        a = store.create_piece("", "x")
        self.assertEqual(store.add_keeper("One line.", a["id"])["piece_title"], "Untitled")

    def test_empty_long_and_repeated_sentences_are_refused_in_plain_words(self):
        with self.assertRaises(ValueError):
            store.add_keeper("   ")
        with self.assertRaises(ValueError) as cm:
            store.add_keeper("x" * (store.MAX_KEEPER + 1))
        self.assertIn("1,200", str(cm.exception))
        store.add_keeper("Count the room.")
        with self.assertRaises(ValueError) as cm:
            store.add_keeper("count   the ROOM.")
        self.assertEqual(str(cm.exception), "You already keep that sentence.")
        with self.assertRaises(LookupError):
            store.add_keeper("Words.", "no-such-piece")

    def test_removing_one_erases_it_from_the_file(self):
        k = store.add_keeper("A line only the writer should read back.")
        keep = store.add_keeper("Another line stays.")
        store.remove_keeper(k["id"])
        self.assertEqual([x["text"] for x in store.list_keepers()], [keep["text"]])
        with self.assertRaises(LookupError):
            store.get_keeper(k["id"])
        db = store.data_dir() / "clearing.db"
        wal = store.data_dir() / "clearing.db-wal"
        raw = db.read_bytes() + (wal.read_bytes() if wal.exists() else b"")
        self.assertNotIn(b"only the writer should read back", raw)

    def test_keepers_outlive_the_piece_they_came_from_but_lose_its_title(self):
        a = store.create_piece("Secret title", "Words.")
        b = store.create_piece("Other", "Words.")
        ka = store.add_keeper("From the first.", a["id"])
        kb = store.add_keeper("From the second.", b["id"])
        store.trash_piece(a["id"])
        store.delete_piece(a["id"])
        left = {k["id"]: k for k in store.list_keepers()}
        self.assertEqual(left[ka["id"]]["text"], "From the first.")
        self.assertEqual((left[ka["id"]]["piece_id"], left[ka["id"]]["piece_title"]), (None, ""))
        self.assertEqual(left[kb["id"]]["piece_title"], "Other")
        raw = (store.data_dir() / "clearing.db").read_bytes()
        self.assertNotIn(b"Secret title", raw)

    def test_they_live_in_the_plugins_data_folder_never_in_the_repository(self):
        store.add_keeper("Kept sentence.")
        self.assertTrue((store.data_dir() / "clearing.db").exists())
        self.assertNotIn(ROOT.resolve(), (store.data_dir().resolve(), *store.data_dir().resolve().parents))
        self.assertFalse(list(ROOT.rglob("clearing.db")))

    def test_the_routes(self):
        p = store.create_piece("Council letter", "x")
        k = run(api.post_keeper({"text": "Count the room.", "piece_id": p["id"]}))
        self.assertEqual(run(api.get_keepers())["keepers"][0]["id"], k["id"])
        with self.assertRaises(HTTPException) as cm:
            run(api.post_keeper({"text": "Count the room."}))
        self.assertEqual((cm.exception.status_code, cm.exception.detail), (400, "You already keep that sentence."))
        out = run(api.post_keeper_remove(k["id"]))
        self.assertEqual(out["keepers"], [])
        with self.assertRaises(HTTPException) as cm:
            run(api.post_keeper_remove(k["id"]))
        self.assertEqual(cm.exception.status_code, 404)


class DrillsTest(unittest.TestCase):
    def setUp(self):
        reset()

    def test_a_drill_is_saved_open_then_finished(self):
        d = store.add_drill("franklin", "open", {"step": "rebuild", "passage": "A passage.", "notes": "note one"})
        self.assertEqual((d["kind"], d["status"], d["data"]["step"]), ("franklin", "open", "rebuild"))
        done = store.update_drill(d["id"], "done", {"step": "compare", "passage": "A passage.", "mine": "My version.", "summary": "Kept 3 of 4 main words."})
        self.assertEqual((done["status"], done["data"]["mine"]), ("done", "My version."))
        self.assertEqual([x["id"] for x in store.list_drills()], [d["id"]])
        store.remove_drill(d["id"])
        self.assertEqual(store.list_drills(), [])

    def test_unknown_kind_status_and_shape_are_refused(self):
        for args in (("juggling", "open", {}), ("half", "later", {}), ("half", "open", "words"), ("half", "open", None)):
            with self.assertRaises(ValueError):
                store.add_drill(*args)

    def test_saved_text_is_cut_and_odd_values_dropped(self):
        d = store.add_drill("half", "done", {"mine": "x" * (store.MAX_DRILL_FIELD + 50), "when": object(), "n": float("nan"), "list": list(range(500))})
        self.assertEqual(len(d["data"]["mine"]), store.MAX_DRILL_FIELD)
        self.assertIsNone(d["data"]["when"])
        self.assertEqual(d["data"]["n"], 0)
        self.assertEqual(len(d["data"]["list"]), 200)

    def test_too_much_at_once_is_refused_in_plain_words(self):
        big = {f"f{i}": "y" * store.MAX_DRILL_FIELD for i in range(5)}
        with self.assertRaises(ValueError) as cm:
            store.add_drill("ladder", "open", big)
        self.assertIn("shorter passages", str(cm.exception))

    def test_a_drill_made_from_a_piece_goes_when_the_piece_is_deleted_forever(self):
        p = store.create_piece("Draft", "Words that are long enough to practice on.")
        mine = store.add_drill("half", "done", {"original": "Words that are long enough"}, piece_id=p["id"])
        free = store.add_drill("franklin", "done", {"passage": "A passage the writer pasted."})
        store.trash_piece(p["id"])
        store.delete_piece(p["id"])
        self.assertEqual([d["id"] for d in store.list_drills()], [free["id"]])
        with self.assertRaises(LookupError):
            store.get_drill(mine["id"])

    def test_the_routes(self):
        p = store.create_piece("Draft", "Words.")
        d = run(api.post_drill({"kind": "half", "status": "open", "data": {"step": "write"}, "piece_id": p["id"]}))
        self.assertEqual(run(api.get_drills())["drills"][0]["id"], d["id"])
        d2 = run(api.post_drill_update(d["id"], {"status": "done", "data": {"step": "result"}}))
        self.assertEqual(d2["status"], "done")
        with self.assertRaises(HTTPException) as cm:
            run(api.post_drill({"kind": "nope", "data": {}}))
        self.assertEqual(cm.exception.status_code, 400)
        self.assertEqual(run(api.post_drill_remove(d["id"]))["drills"], [])
        with self.assertRaises(HTTPException) as cm:
            run(api.post_drill_update(d["id"], {"status": "open", "data": {}}))
        self.assertEqual(cm.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
