// This file is the bot's "brain" — given whatever the customer just
// sent, and where they currently are in the ordering flow, it decides
// what to say back and what the next step should be. Every step we
// designed together (branch -> food -> extras -> drink -> notes ->
// cart -> fulfillment -> payment) lives here as one block below.

const wa = require("./whatsappService");
const menu = require("./menuService");
const state = require("./stateService");
const orders = require("./orderService");
const alerts = require("./alertService");
const { notifyStaff } = require("./notifyService");

// Which extras count as "Protein Extras" vs "Other Extras" — this
// matches the split we designed to stay under WhatsApp's 10-item cap.
const PROTEIN_EXTRAS = [
  "Extra Waakye",
  "Extra Fish",
  "Extra Meat",
  "Extra Chicken",
  "Extra Sausage",
  "Extra Wele",
];

// Safely reads the number out of an id like "item_12". Returns null
// for anything that isn't a real whole number, so a malformed tap
// can never crash the bot.
function parseId(id, prefix) {
  if (!id || !id.startsWith(prefix)) return null;
  const n = Number(id.slice(prefix.length));
  return Number.isInteger(n) && n > 0 ? n : null;
}

function money(n) {
  return `₵${Number(n).toFixed(0)}`;
}

function splitExtras(allExtras) {
  const protein = allExtras.filter((e) => PROTEIN_EXTRAS.includes(e.name));
  const other = allExtras.filter((e) => !PROTEIN_EXTRAS.includes(e.name));
  return { protein, other };
}

function lineDescription(item) {
  let line = `${item.quantity}x ${item.name}`;
  if (item.notes) line += ` (${item.notes})`;
  line += ` — ${money(Number(item.unit_price) * item.quantity)}`;
  const parts = [line];
  for (const extra of item.extras || []) {
    parts.push(`  + ${extra.name} — ${money(extra.price)}`);
  }
  if (item.drink) {
    parts.push(
      `${item.drink.quantity}x ${item.drink.name} — ${money(Number(item.drink.price) * item.drink.quantity)}`,
    );
  }
  return parts.join("\n");
}

function cartSummaryText(cart) {
  const lines = cart.map(lineDescription).join("\n");
  return `${lines}\n\n*Total: ${money(orders.cartTotal(cart))}*`;
}

async function sendBranchSelection(to) {
  const branches = await menu.getBranches();
  await wa.sendButtons(
    to,
    "Welcome to Laura's Waakye! 🍚 Good food, good taste.\nWhich branch would you like to order from?",
    branches.map((b) => ({ id: `branch_${b.id}`, title: b.name })),
  );
}

async function sendFoodMenu(to, branchId) {
  const items = await menu.getMenuItems(branchId, "food");
  await wa.sendList(to, "Here's our menu:", "View Menu", [
    {
      title: "Food",
      rows: items.map((i) => ({
        id: `item_${i.id}`,
        title: i.name,
        description: money(i.price),
      })),
    },
  ]);
}

async function sendQuantityPicker(to, label) {
  await wa.sendList(to, `How many ${label} would you like?`, "Select", [
    {
      title: "Quantity",
      rows: [
        { id: "qty_1", title: "1" },
        { id: "qty_2", title: "2" },
        { id: "qty_3", title: "3" },
        { id: "qty_other", title: "Other (type a number)" },
      ],
    },
  ]);
}

async function sendExtrasCategoryPrompt(to, looping) {
  await wa.sendButtons(
    to,
    looping
      ? "Would you like another extra?"
      : "Would you like any extras with that?",
    [
      { id: "extracat_protein", title: "Protein Extras" },
      { id: "extracat_other", title: "Other Extras" },
      { id: "extracat_done", title: looping ? "Done" : "No extras" },
    ],
  );
}

async function sendExtrasList(to, branchId, category) {
  const all = await menu.getMenuItems(branchId, "extra");
  const { protein, other } = splitExtras(all);
  const list = category === "protein" ? protein : other;
  await wa.sendList(to, "Pick an extra:", "View Extras", [
    {
      title: category === "protein" ? "Protein Extras" : "Other Extras",
      rows: list.map((i) => ({
        id: `extra_${i.id}`,
        title: i.name,
        description: money(i.price),
      })),
    },
  ]);
}

async function sendDrinkList(to, branchId) {
  const drinks = await menu.getMenuItems(branchId, "drink");
  await wa.sendList(to, "Would you like a drink with that?", "View Drinks", [
    {
      title: "Drinks",
      rows: [
        ...drinks.map((d) => ({
          id: `drink_${d.id}`,
          title: d.name,
          description: money(d.price),
        })),
        { id: "drink_none", title: "No drink" },
      ],
    },
  ]);
}

async function sendNotesPrompt(to) {
  await wa.sendButtons(
    to,
    'Any notes for this item? (e.g. "extra fish", "less spicy") Or tap Skip.',
    [{ id: "notes_skip", title: "Skip" }],
  );
}

async function sendCartReview(to, cart) {
  await wa.sendButtons(
    to,
    `Here's what you've got so far:\n\n${cartSummaryText(cart)}\n\nWould you like to add anything else?`,
    [
      { id: "cart_addmore", title: "Add more" },
      { id: "cart_checkout", title: "Checkout" },
    ],
  );
}

async function sendCheckoutSummary(to, cart) {
  await wa.sendButtons(
    to,
    `Here's your order:\n\n${cartSummaryText(cart)}\n\nIs this correct?`,
    [
      { id: "confirm_yes", title: "Confirm" },
      { id: "confirm_edit", title: "Edit" },
    ],
  );
}

async function sendFulfillmentPrompt(to) {
  await wa.sendButtons(to, "Pickup or delivery?", [
    { id: "fulfill_pickup", title: "Pickup" },
    { id: "fulfill_delivery", title: "Delivery" },
  ]);
}

async function sendPaymentPrompt(to) {
  await wa.sendButtons(to, "How would you like to pay?", [
    { id: "pay_momo", title: "Pay now (MoMo)" },
    { id: "pay_pickup", title: "Pay on pickup" },
  ]);
}

async function sendCouldNotUnderstand(to, retryFn) {
  await wa.sendText(to, "Sorry, I didn't quite catch that! 🙏");
  await retryFn();
}

// Re-shows whatever the current step's question was, so a stray
// message mid-flow gets a helpful nudge instead of a dead end.
async function reprompt(to, s) {
  switch (s.current_step) {
    case "branch_selection":
      return sendBranchSelection(to);
    case "browsing":
      return sendFoodMenu(to, s.selected_branch_id);
    case "item_quantity":
      return sendQuantityPicker(to, s.pending_item.name);
    case "item_extras":
      return sendExtrasCategoryPrompt(
        to,
        (s.pending_item.extras || []).length > 0,
      );
    case "item_drink":
      return sendDrinkList(to, s.selected_branch_id);
    case "item_notes":
      return sendNotesPrompt(to);
    case "cart_review":
      return sendCartReview(to, s.cart_data);
    case "fulfillment":
      return sendFulfillmentPrompt(to);
    case "delivery_address":
      return wa.sendText(
        to,
        "Please share your delivery location (you can type your address).",
      );
    case "payment":
      return sendPaymentPrompt(to);
    default:
      return sendBranchSelection(to);
  }
}

async function finishOrder(to, customer, s, paymentStatus) {
  const branch = await menu.getBranchById(s.selected_branch_id);
  const order = await orders.createOrder({
    branchId: s.selected_branch_id,
    customerId: customer.id,
    cart: s.cart_data,
    fulfillmentType: s.pending_item.fulfillmentType,
    deliveryAddress: s.pending_item.deliveryAddress,
    paymentStatus,
  });
  await state.markCustomerOrdered(customer.id);
  await state.clearState(customer.id);

  notifyStaff(
    `🆕 New order #${order.dailySequence} — ${branch.name}\n${cartSummaryText(s.cart_data)}\n${s.pending_item.fulfillmentType === "delivery" ? "🛵 Delivery: " + (s.pending_item.deliveryAddress || "") : "🏠 Pickup"}`,
  );

  const paidLine = paymentStatus === "paid" ? " (Paid)" : "";
  await wa.sendText(
    to,
    `✅ Order confirmed!\n*Order #${order.dailySequence} — ${branch.name}*\n\n${cartSummaryText(s.cart_data)}${paidLine}\nEstimated wait: ~20 mins\nWe'll message you when it's ready!`,
  );
}

function describeIncoming(incoming) {
  if (incoming.type === "text") return `"${incoming.text}"`;
  if (incoming.type === "interactive")
    return `tapped "${incoming.title || incoming.replyId}"`;
  if (incoming.type === "location")
    return `shared a location: ${incoming.locationText}`;
  return incoming.type;
}

async function sendLiveOrderMenu(to, live) {
  await wa.sendButtons(
    to,
    `Hi again! 👋 Your order #${live.daily_sequence} (${live.branch_name}) is currently *${live.status}*.\nWhat would you like to do?`,
    [
      { id: "live_new", title: "New order" },
      { id: "live_change", title: "Change my order" },
      { id: "live_status", title: "Order status" },
    ],
  );
}

async function handleMessage(to, customer, s, incoming) {
  // If the bot fails to understand someone once, it politely re-asks.
  // The second time in a row, it also flags a human on the dashboard,
  // so nobody gets stuck in a loop with a bot.
  const sendCouldNotUnderstand = async (_to, retryFn) => {
    const misses = await state.bumpMisses(customer.id);
    if (misses >= 2) {
      await alerts.createAlert({
        customerId: customer.id,
        whatsappNumber: to,
        reason: "confused",
        detail: `Bot couldn't understand: ${describeIncoming(incoming)} (during step: ${s ? s.current_step : "start"})`,
      });
      if (misses === 2) {
        await wa.sendText(
          to,
          "Sorry about that 🙏 I've asked our team to help — someone will message you shortly.",
        );
      } else {
        await wa.sendText(to, "Sorry, I didn't quite catch that! 🙏");
      }
    } else {
      await wa.sendText(to, "Sorry, I didn't quite catch that! 🙏");
    }
    await retryFn();
  };

  // Taps on the "you already have an order" menu work whether the
  // customer has a saved conversation or not.
  if (
    incoming.type === "interactive" &&
    incoming.replyId.startsWith("live_") &&
    (!s || s.current_step === "with_staff")
  ) {
    const live = await orders.getLiveOrderForCustomer(customer.id);
    if (incoming.replyId === "live_new") {
      await sendBranchSelection(to);
      await state.saveState(customer.id, {
        currentStep: "branch_selection",
        selectedBranchId: null,
        cartData: [],
        pendingItem: null,
      });
      return;
    }
    if (incoming.replyId === "live_status") {
      const latest = await orders.getLatestOrderForCustomer(customer.id);
      await wa.sendText(
        to,
        latest
          ? `Order #${latest.daily_sequence} (${latest.branch_name}) is currently: *${latest.status}*`
          : "You don't have any orders with us yet!",
      );
      return;
    }
    if (incoming.replyId === "live_change") {
      await alerts.createAlert({
        customerId: customer.id,
        whatsappNumber: to,
        reason: "order_change",
        detail: live
          ? `Customer wants to change order #${live.daily_sequence} (${live.branch_name}, currently ${live.status}).`
          : "Customer wants to change an order.",
      });
      await wa.sendText(
        to,
        "No problem! Please tell us what you'd like to change and our team will reply shortly 🙏",
      );
      await state.saveState(customer.id, {
        currentStep: "with_staff",
        selectedBranchId: null,
        cartData: [],
        pendingItem: { acked: false },
      });
      return;
    }
  }

  // The "status" command works from anywhere, any time.
  if (
    incoming.type === "text" &&
    incoming.text.trim().toLowerCase() === "status"
  ) {
    const latest = await orders.getLatestOrderForCustomer(customer.id);
    if (latest) {
      await wa.sendText(
        to,
        `Order #${latest.daily_sequence} (${latest.branch_name}) is currently: *${latest.status}*`,
      );
    } else {
      await wa.sendText(to, "You don't have any orders with us yet!");
    }
    return;
  }

  // Brand new conversation (no state row, or it was just cleared as stale).
  if (!s) {
    // If they have an order in progress, a stray "hi" is more likely
    // about THAT order than a brand-new one, so ask which.
    const live = await orders.getLiveOrderForCustomer(customer.id);
    if (live) {
      await sendLiveOrderMenu(to, live);
      return;
    }
    await sendBranchSelection(to);
    await state.saveState(customer.id, {
      currentStep: "branch_selection",
      selectedBranchId: null,
      cartData: [],
      pendingItem: null,
    });
    return;
  }

  const id = incoming.type === "interactive" ? incoming.replyId : null;
  const cart = s.cart_data || [];
  const pending = s.pending_item || {};

  switch (s.current_step) {
    case "with_staff": {
      // The customer is talking to a human now. Pass everything they
      // send along to the team, instead of the bot trying to answer.
      const text =
        incoming.type === "text" ? incoming.text : describeIncoming(incoming);
      await alerts.addCustomerMessage({
        customerId: customer.id,
        whatsappNumber: to,
        text,
      });
      if (!pending.acked) {
        // Only acknowledge the first message, so we don't spam them.
        await wa.sendButtons(
          to,
          "Got it ✅ I've passed that on — our team will reply here shortly.",
          [{ id: "live_new", title: "Start a new order" }],
        );
      }
      await state.saveState(customer.id, {
        currentStep: "with_staff",
        selectedBranchId: null,
        cartData: [],
        pendingItem: { acked: true },
      });
      return;
    }

    case "branch_selection": {
      if (!id || !id.startsWith("branch_"))
        return sendCouldNotUnderstand(to, () => sendBranchSelection(to));
      const branchId = parseId(id, "branch_");
      const branch = branchId ? await menu.getBranchById(branchId) : null;
      if (!branch)
        return sendCouldNotUnderstand(to, () => sendBranchSelection(to));
      await sendFoodMenu(to, branchId);
      await state.saveState(customer.id, {
        currentStep: "browsing",
        selectedBranchId: branchId,
        cartData: cart,
        pendingItem: null,
      });
      return;
    }

    case "browsing": {
      const itemId = parseId(id, "item_");
      const item = itemId ? await menu.getMenuItemById(itemId) : null;
      if (!item || item.category !== "food")
        return sendCouldNotUnderstand(to, () =>
          sendFoodMenu(to, s.selected_branch_id),
        );
      const newPending = {
        menu_item_id: item.id,
        name: item.name,
        unit_price: item.price,
        quantity: null,
        extras: [],
        drink: null,
        notes: null,
      };
      await sendQuantityPicker(to, item.name);
      await state.saveState(customer.id, {
        currentStep: "item_quantity",
        selectedBranchId: s.selected_branch_id,
        cartData: cart,
        pendingItem: newPending,
      });
      return;
    }

    case "item_quantity": {
      if (pending.expect === "qty_text") {
        const n = incoming.type === "text" ? parseInt(incoming.text, 10) : NaN;
        if (!n || n < 1)
          return sendCouldNotUnderstand(to, () =>
            wa.sendText(to, "Please type a number, e.g. 4"),
          );
        pending.quantity = n;
        pending.expect = null;
        await sendExtrasCategoryPrompt(to, false);
        await state.saveState(customer.id, {
          currentStep: "item_extras",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      if (id === "qty_other") {
        pending.expect = "qty_text";
        await wa.sendText(to, "Please type how many.");
        await state.saveState(customer.id, {
          currentStep: "item_quantity",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      const chosenQty = parseId(id, "qty_");
      if (!chosenQty)
        return sendCouldNotUnderstand(to, () =>
          sendQuantityPicker(to, pending.name),
        );
      pending.quantity = chosenQty;
      await sendExtrasCategoryPrompt(to, false);
      await state.saveState(customer.id, {
        currentStep: "item_extras",
        selectedBranchId: s.selected_branch_id,
        cartData: cart,
        pendingItem: pending,
      });
      return;
    }

    case "item_extras": {
      if (id === "extracat_protein" || id === "extracat_other") {
        const category = id === "extracat_protein" ? "protein" : "other";
        await sendExtrasList(to, s.selected_branch_id, category);
        await state.saveState(customer.id, {
          currentStep: "item_extras",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      if (id === "extracat_done") {
        await sendDrinkList(to, s.selected_branch_id);
        await state.saveState(customer.id, {
          currentStep: "item_drink",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      if (id && id.startsWith("extra_")) {
        const extraId = parseId(id, "extra_");
        const extraItem = extraId ? await menu.getMenuItemById(extraId) : null;
        if (!extraItem || extraItem.category !== "extra") {
          return sendCouldNotUnderstand(to, () =>
            sendExtrasCategoryPrompt(to, (pending.extras || []).length > 0),
          );
        }
        pending.extras = pending.extras || [];
        pending.extras.push({
          menu_item_id: extraItem.id,
          name: extraItem.name,
          price: extraItem.price,
        });
        await sendExtrasCategoryPrompt(to, true);
        await state.saveState(customer.id, {
          currentStep: "item_extras",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      return sendCouldNotUnderstand(to, () =>
        sendExtrasCategoryPrompt(to, (pending.extras || []).length > 0),
      );
    }

    case "item_drink": {
      if (id === "drink_none") {
        await sendNotesPrompt(to);
        await state.saveState(customer.id, {
          currentStep: "item_notes",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      if (id && id.startsWith("drink_")) {
        const drinkId = parseId(id, "drink_");
        const drinkItem = drinkId ? await menu.getMenuItemById(drinkId) : null;
        if (!drinkItem || drinkItem.category !== "drink")
          return sendCouldNotUnderstand(to, () =>
            sendDrinkList(to, s.selected_branch_id),
          );
        pending.drinkChoice = {
          menu_item_id: drinkItem.id,
          name: drinkItem.name,
          price: drinkItem.price,
        };
        await sendQuantityPicker(to, drinkItem.name);
        await state.saveState(customer.id, {
          currentStep: "item_drink_qty",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      return sendCouldNotUnderstand(to, () =>
        sendDrinkList(to, s.selected_branch_id),
      );
    }

    case "item_drink_qty": {
      let qty = null;
      if (pending.expect === "drink_qty_text") {
        const n = incoming.type === "text" ? parseInt(incoming.text, 10) : NaN;
        if (!n || n < 1)
          return sendCouldNotUnderstand(to, () =>
            wa.sendText(to, "Please type a number, e.g. 2"),
          );
        qty = n;
        pending.expect = null;
      } else if (id === "qty_other") {
        pending.expect = "drink_qty_text";
        await wa.sendText(to, "Please type how many.");
        await state.saveState(customer.id, {
          currentStep: "item_drink_qty",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      } else if (id && id.startsWith("qty_") && parseId(id, "qty_")) {
        qty = parseId(id, "qty_");
      } else {
        return sendCouldNotUnderstand(to, () =>
          sendQuantityPicker(to, pending.drinkChoice.name),
        );
      }
      pending.drink = { ...pending.drinkChoice, quantity: qty };
      delete pending.drinkChoice;
      await sendNotesPrompt(to);
      await state.saveState(customer.id, {
        currentStep: "item_notes",
        selectedBranchId: s.selected_branch_id,
        cartData: cart,
        pendingItem: pending,
      });
      return;
    }

    case "item_notes": {
      if (id === "notes_skip") {
        pending.notes = null;
      } else if (incoming.type === "text") {
        pending.notes = incoming.text.slice(0, 200);
      } else {
        return sendCouldNotUnderstand(to, () => sendNotesPrompt(to));
      }
      const newCart = [...cart, pending];
      await sendCartReview(to, newCart);
      await state.saveState(customer.id, {
        currentStep: "cart_review",
        selectedBranchId: s.selected_branch_id,
        cartData: newCart,
        pendingItem: null,
      });
      return;
    }

    case "cart_review": {
      if (id === "cart_addmore") {
        await sendFoodMenu(to, s.selected_branch_id);
        await state.saveState(customer.id, {
          currentStep: "browsing",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: null,
        });
        return;
      }
      if (id === "cart_checkout") {
        await sendCheckoutSummary(to, cart);
        await state.saveState(customer.id, {
          currentStep: "checkout",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: null,
        });
        return;
      }
      return sendCouldNotUnderstand(to, () => sendCartReview(to, cart));
    }

    case "checkout": {
      if (id === "confirm_edit") {
        await sendCartReview(to, cart);
        await state.saveState(customer.id, {
          currentStep: "cart_review",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: null,
        });
        return;
      }
      if (id === "confirm_yes") {
        await sendFulfillmentPrompt(to);
        await state.saveState(customer.id, {
          currentStep: "fulfillment",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: {},
        });
        return;
      }
      return sendCouldNotUnderstand(to, () => sendCheckoutSummary(to, cart));
    }

    case "fulfillment": {
      if (id === "fulfill_pickup") {
        pending.fulfillmentType = "pickup";
        await sendPaymentPrompt(to);
        await state.saveState(customer.id, {
          currentStep: "payment",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      if (id === "fulfill_delivery") {
        pending.fulfillmentType = "delivery";
        await wa.sendText(
          to,
          "Please share your delivery location. You can type your address, or share a WhatsApp location pin.",
        );
        await state.saveState(customer.id, {
          currentStep: "delivery_address",
          selectedBranchId: s.selected_branch_id,
          cartData: cart,
          pendingItem: pending,
        });
        return;
      }
      return sendCouldNotUnderstand(to, () => sendFulfillmentPrompt(to));
    }

    case "delivery_address": {
      if (incoming.type !== "text" && incoming.type !== "location") {
        return sendCouldNotUnderstand(to, () =>
          wa.sendText(to, "Please type your delivery address."),
        );
      }
      pending.deliveryAddress =
        incoming.type === "location" ? incoming.locationText : incoming.text;
      await sendPaymentPrompt(to);
      await state.saveState(customer.id, {
        currentStep: "payment",
        selectedBranchId: s.selected_branch_id,
        cartData: cart,
        pendingItem: pending,
      });
      return;
    }

    case "payment": {
      if (id === "pay_pickup") {
        await finishOrder(to, customer, s, "pending");
        return;
      }
      if (id === "pay_momo") {
        // MoMo charging isn't wired in yet — this is where the
        // requestToPay call gets added. For now we complete the
        // order the same way as "pay on pickup" so the flow still
        // works end-to-end while that piece is built separately.
        await wa.sendText(
          to,
          "Online MoMo payment is being finalized on our end — for now we've marked this as pay on pickup.",
        );
        await finishOrder(to, customer, s, "pending");
        return;
      }
      return sendCouldNotUnderstand(to, () => sendPaymentPrompt(to));
    }

    default:
      return sendCouldNotUnderstand(to, () => reprompt(to, s));
  }
}

module.exports = { handleMessage };
